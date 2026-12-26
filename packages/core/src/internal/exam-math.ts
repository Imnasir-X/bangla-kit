/** Reads and works out mathematical expressions, so that two ways of writing one answer can be compared. */

/** A complex number. School answers have roots of negative numbers and i in them. */
export type C = readonly [re: number, im: number];

export type Node =
  | { t: "num"; v: number }
  | { t: "var"; name: string }
  | { t: "op"; op: "+" | "-" | "*" | "/" | "^"; a: Node; b: Node }
  | { t: "neg"; a: Node }
  | { t: "call"; f: string; a: Node; base?: Node };

const mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const div = (a: C, b: C): C => {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
const exp = (a: C): C => [Math.exp(a[0]) * Math.cos(a[1]), Math.exp(a[0]) * Math.sin(a[1])];
const ln = (a: C): C => [Math.log(Math.hypot(a[0], a[1])), Math.atan2(a[1], a[0])];
const size = (a: C): number => Math.hypot(a[0], a[1]);
/**
 * 0.1 + 0.2 - 0.3 and sin π are 0, and not 1e-16. This is put right here, where it is known how large the
 * numbers were. A fixed limit at the end would take 1.6×10^-19 and 3×10^-19 for the same charge.
 */
const add = (a: C, b: C): C => {
  const out: C = [a[0] + b[0], a[1] + b[1]];
  return size(out) < 1e-12 * Math.max(size(a), size(b)) ? [0, 0] : out;
};
const sub = (a: C, b: C): C => add(a, [0 - b[0], 0 - b[1]]);
const tidy = (a: C, out: C): C =>
  size(a) > 1e-3 && size(out) < 4e-15 * Math.max(1, size(a)) ? [0, 0] : out;
const I: C = [0, 1];
const ONE: C = [1, 0];

function pow(a: C, b: C): C {
  if (b[1] === 0 && Number.isInteger(b[0]) && Math.abs(b[0]) <= 64) {
    let out: C = ONE;
    for (let i = 0; i < Math.abs(b[0]); i++) out = mul(out, a);
    return b[0] < 0 ? div(ONE, out) : out;
  }
  if (a[0] === 0 && a[1] === 0) return b[0] > 0 ? [0, 0] : [NaN, NaN];
  return exp(mul(b, ln(a)));
}
const root = (a: C): C => pow(a, [0.5, 0]);
const sin = (a: C): C =>
  tidy(a, [Math.sin(a[0]) * Math.cosh(a[1]), Math.cos(a[0]) * Math.sinh(a[1])]);
const cos = (a: C): C =>
  tidy(a, [Math.cos(a[0]) * Math.cosh(a[1]), -Math.sin(a[0]) * Math.sinh(a[1])]);
const asin = (a: C): C => {
  const r = ln(add(mul(I, a), root(sub(ONE, mul(a, a)))));
  return [r[1], -r[0]];
};
const atan = (a: C): C => {
  const r = sub(ln(sub(ONE, mul(I, a))), ln(add(ONE, mul(I, a))));
  return mul([0, 0.5], r);
};

const CALLS: Readonly<Record<string, (a: C) => C>> = {
  sin,
  cos,
  tan: (a) => div(sin(a), cos(a)),
  cot: (a) => div(cos(a), sin(a)),
  sec: (a) => div(ONE, cos(a)),
  csc: (a) => div(ONE, sin(a)),
  asin,
  acos: (a) => sub([Math.PI / 2, 0], asin(a)),
  atan,
  acot: (a) => sub([Math.PI / 2, 0], atan(a)),
  asec: (a) => sub([Math.PI / 2, 0], asin(div(ONE, a))),
  acsc: (a) => asin(div(ONE, a)),
  ln,
  exp,
  sqrt: root,
  cbrt: (a) => (a[1] === 0 ? [Math.cbrt(a[0]), 0] : pow(a, [1 / 3, 0])),
  abs: (a) => [Math.hypot(a[0], a[1]), 0],
  fact: (a) => {
    if (a[1] !== 0 || !Number.isInteger(a[0]) || a[0] < 0 || a[0] > 170) return [NaN, NaN];
    let out = 1;
    for (let i = 2; i <= a[0]; i++) out *= i;
    return [out, 0];
  },
};

export type Values = Readonly<Record<string, C>>;

export function work(n: Node, values: Values = {}): C {
  switch (n.t) {
    case "num":
      return [n.v, 0];
    case "var":
      return n.name === "i" ? I : (values[n.name] ?? [NaN, NaN]);
    case "neg": {
      const a = work(n.a, values);
      return [0 - a[0], 0 - a[1]]; // never -0, which would turn √(-4) into -2i
    }
    case "call": {
      const a = work(n.a, values);
      if (n.f === "log") return div(ln(a), ln(n.base ? work(n.base, values) : [10, 0]));
      return (CALLS[n.f] as (a: C) => C)(a);
    }
    case "op": {
      const a = work(n.a, values);
      const b = work(n.b, values);
      return { "+": add, "-": sub, "*": mul, "/": div, "^": pow }[n.op](a, b);
    }
  }
}

/** The letters that stand for a number. */
export function letters(n: Node, into = new Set<string>()): Set<string> {
  if (n.t === "var" && n.name !== "i") into.add(n.name);
  if (n.t === "op") letters(n.b, into);
  if (n.t === "call" && n.base) letters(n.base, into);
  if (n.t !== "num" && n.t !== "var") letters(n.a, into);
  return into;
}

const FUNCTIONS: Readonly<Record<string, string>> = {
  arcsin: "asin",
  arccos: "acos",
  arctan: "atan",
  arccot: "acot",
  arcsec: "asec",
  arccosec: "acsc",
  arccsc: "acsc",
  cosec: "csc",
  sin: "sin",
  cos: "cos",
  tan: "tan",
  cot: "cot",
  sec: "sec",
  csc: "csc",
  log: "log",
  ln: "ln",
  exp: "exp",
  sqrt: "sqrt",
  cbrt: "cbrt",
};
const NAMES = Object.keys(FUNCTIONS).sort((a, b) => b.length - a.length);
const DEPTH = 40;

type Token = { t: "num" | "name" | "fn" | "sign"; v: string; spaced: boolean };

function tokens(text: string): Token[] | undefined {
  const out: Token[] = [];
  let at = 0;
  let spaced = false;
  while (at < text.length) {
    const rest = text.slice(at);
    const space = /^\s+/.exec(rest);
    if (space) {
      at += space[0].length;
      spaced = true;
      continue;
    }
    const number = /^(?:\d+(?:\.\d+)?|\.\d+)/.exec(rest);
    const fn = NAMES.find((n) => rest.toLowerCase().startsWith(n));
    const name = /^[A-Za-zα-ωΑ-Ω](?:_?\d+(?![.\d])|_[A-Za-z])?/.exec(rest);
    const sign = /^[-+*/^()|!√∛]/.exec(rest);
    const found = number ?? (fn ? [rest.slice(0, fn.length)] : (name ?? sign));
    if (!found) return undefined;
    out.push({
      t: number ? "num" : fn ? "fn" : name ? "name" : "sign",
      v: fn ? (FUNCTIONS[fn] as string) : found[0].replace("_", ""),
      spaced,
    });
    at += found[0].length;
    spaced = false;
    // log_2 8, and log₂8 which was made into the same thing
    const base = out.at(-1)?.v === "log" && /^_(\d+|[A-Za-z])\s?/.exec(text.slice(at));
    if (base) {
      out.push({ t: "sign", v: `_${base[1] as string}`, spaced });
      at += base[0].length;
    }
  }
  return out;
}

/**
 * Reads an expression that was already cleaned: ASCII digits, * and / and ^, no words.
 * Gives undefined for anything that it does not fully understand. "other" takes the less likely meaning
 * of a/bc.
 */
export function readMath(text: string, other = false): Node | undefined {
  if (text.length > 300) return undefined;
  const list = tokens(text);
  if (!list || list.length === 0) return undefined;
  let at = 0;
  let depth = 0;
  let bars = 0;
  const peek = (): string | undefined => list[at]?.v;
  const isSign = (v: string): boolean => list[at]?.t === "sign" && peek() === v;
  const take = (v: string): boolean => (isSign(v) ? (at++, true) : false);
  const fail = (): never => {
    throw new SyntaxError("Not an expression");
  };

  function sum(): Node {
    if (++depth > DEPTH) fail();
    let a = product();
    for (;;) {
      if (take("+")) a = { t: "op", op: "+", a, b: product() };
      else if (take("-")) a = { t: "op", op: "-", a, b: product() };
      else break;
    }
    depth--;
    return a;
  }
  /** Whether the next thing can be multiplied without a sign: 2x, 3(x+1), x√2. */
  function follows(): boolean {
    const next = list?.[at];
    if (!next) return false;
    if (next.t === "sign")
      return ["(", "√", "∛"].includes(next.v) || (next.v === "|" && bars === 0);
    return next.t !== "num";
  }
  function product(): Node {
    let a = signed();
    for (;;) {
      if (take("*")) a = { t: "op", op: "*", a, b: signed() };
      else if (take("/")) {
        // People write b/2a for b/(2a), but 1/2 x and 1/2mv² for a half of it.
        const together = (a.t === "num") === other;
        let b = signed();
        while (together && follows() && !list?.[at]?.spaced)
          b = { t: "op", op: "*", a: b, b: power() };
        a = { t: "op", op: "/", a, b };
      } else if (follows()) a = { t: "op", op: "*", a, b: power() };
      else return a;
    }
  }
  function signed(): Node {
    if (++depth > DEPTH) fail();
    const out: Node = take("-") ? { t: "neg", a: signed() } : take("+") ? signed() : power();
    depth--;
    return out;
  }
  function power(): Node {
    let a = single();
    while (take("!")) a = { t: "call", f: "fact", a };
    return take("^") ? { t: "op", op: "^", a, b: signed() } : a;
  }
  /** What a function takes without brackets: sin 2x, but only sin x in sin x cos x. */
  function argument(): Node {
    if (isSign("(")) return power();
    let a = signed();
    while (follows() && list?.[at]?.t === "name" && !list[at]?.spaced)
      a = { t: "op", op: "*", a, b: power() };
    if (isSign("/") && a.t === "var" && !list?.[at]?.spaced && list?.[at + 1]?.t === "num") {
      at++;
      a = { t: "op", op: "/", a, b: power() };
    }
    return a;
  }
  function single(): Node {
    const token = list?.[at];
    if (!token) return fail();
    at++;
    if (token.t === "num") {
      // 2 1/3 is two and a third
      const [top, bar, bottom] = [list?.[at], list?.[at + 1], list?.[at + 2]];
      const whole = /^\d+$/;
      if (top?.t === "num" && bar?.v === "/" && bottom?.t === "num") {
        if (![token.v, top.v, bottom.v].every((v) => whole.test(v)) || +top.v >= +bottom.v) fail();
        at += 3;
        return { t: "num", v: +token.v + +top.v / +bottom.v };
      }
      return { t: "num", v: Number(token.v) };
    }
    if (token.t === "name") {
      if (token.v === "π") return { t: "num", v: Math.PI };
      if (token.v === "e") return { t: "num", v: Math.E };
      return { t: "var", name: token.v };
    }
    if (token.t === "fn") {
      let f = token.v;
      const base = peek()?.startsWith("_") ? readMath((list?.[at++]?.v ?? "").slice(1)) : undefined;
      let up: Node | undefined;
      if (take("^")) {
        const bracket = take("(");
        up = signed();
        if (bracket && !take(")")) fail();
        // sin^-1 x is the angle, and not 1 / sin x
        if (work(up)[0] === -1 && CALLS[`a${f}`]) {
          f = `a${f}`;
          up = undefined;
        }
      }
      const call: Node = { t: "call", f, a: argument(), ...(base && { base }) };
      return up ? { t: "op", op: "^", a: call, b: up } : call;
    }
    if (token.v === "(") {
      const inside = bars;
      bars = 0;
      const a = sum();
      bars = inside;
      return take(")") ? a : fail();
    }
    if (token.v === "|") {
      bars++;
      const a = sum();
      bars--;
      return take("|") ? { t: "call", f: "abs", a } : fail();
    }
    if (token.v === "√") return { t: "call", f: "sqrt", a: single() };
    if (token.v === "∛") return { t: "call", f: "cbrt", a: single() };
    return fail();
  }

  try {
    const out = sum();
    return at === list.length ? out : undefined;
  } catch {
    return undefined; // from fail(), which is the only thing here that throws
  }
}

export const near = (a: C, b: C, within = 1e-7): boolean =>
  size([a[0] - b[0], a[1] - b[1]]) <= within * Math.max(size(a), size(b));
/** Zero, and something so small that it may be zero too. */
export const doubtful = (a: number, b: number): boolean =>
  a !== b && Math.min(a, b) === 0 && Math.max(a, b) < 1e-9;
export const usable = (a: C): boolean =>
  Number.isFinite(a[0]) && Number.isFinite(a[1]) && size(a) < 1e12;

/** The same "random" numbers every time, so that an answer is never marked in two ways. */
export function dice(seed = 7): () => number {
  let s = seed;
  return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
}
export function somewhere(
  names: Iterable<string>,
  random: () => number,
  kind: "positive" | "real" | "any",
  scale = 1,
): Values {
  const pick = (): number =>
    scale * (0.3 + random() * 3) * (kind !== "positive" && random() < 0.5 ? -1 : 1);
  return Object.fromEntries(
    [...names].map((n) => [n, [pick(), kind === "any" ? pick() / 3 : 0] as const]),
  );
}

export type Match = "same" | "different" | "positive" | "constant" | "unclear";

/**
 * Whether two expressions are the same for all values. "positive": only when the letters are positive,
 * as in √(x²) and x. "constant": they differ by a number that is always the same.
 */
export function compareMath(a: Node, b: Node): Match {
  const names = letters(b, letters(a));
  if (names.size === 0) {
    const [x, y] = [work(a), work(b)];
    if (!usable(x) || !usable(y)) return "unclear";
    if (doubtful(size(x), size(y))) return "unclear";
    return near(x, y) ? "same" : "different";
  }
  const random = dice();
  const run = (kind: "positive" | "real", times: number, scale = 1) => {
    let used = 0;
    let same = 0;
    const gaps: { gap: C; most: number }[] = [];
    for (let i = 0; i < times; i++) {
      const values = somewhere(names, random, kind, scale);
      const [x, y] = [work(a, values), work(b, values)];
      if (!usable(x) || !usable(y) || doubtful(size(x), size(y))) continue;
      used++;
      if (near(x, y)) same++;
      gaps.push({ gap: sub(x, y), most: Math.max(size(x), size(y)) });
    }
    const [first] = gaps;
    const constant =
      first !== undefined &&
      gaps.every((g) => size(sub(g.gap, first.gap)) <= 1e-9 * Math.max(g.most, first.most));
    return { used, same, all: used >= 4 && same === used, constant };
  };
  const positive = run("positive", 12);
  const real = run("real", 16);
  if (positive.used < 4) return "unclear";
  if (positive.all) {
    if (!real.all && real.used >= 4) return "positive";
    // |x - 5| and 5 - x are the same for every small number. Large ones can also differ because of
    // rounding, so they never make an answer wrong.
    const far = [6, 40].map((scale) => run("real", 12, scale));
    return far.every((f) => f.same === f.used) ? "same" : "unclear";
  }
  return positive.constant ? "constant" : "different";
}

/** How large the parts of an expression are. x² - 4 has parts of about 4, also where it is zero. */
function parts(n: Node, values: Values): number {
  const all = size(work(n, values));
  if (n.t === "neg") return parts(n.a, values);
  if (n.t === "call") return Math.max(all, 1);
  if (n.t !== "op") return all;
  const [a, b] = [parts(n.a, values), size(work(n.b, values))];
  if (n.op === "*") return a * parts(n.b, values);
  if (n.op === "/") return a / b;
  if (n.op === "^") return n.b.t === "num" ? a ** b : all;
  return Math.max(a, parts(n.b, values));
}

/** Points at which the expression is zero, found by trying. */
function zeros(f: Node, names: readonly string[], random: () => number): Values[] {
  const own = [...letters(f)];
  const out: Values[] = [];
  for (let attempt = 0; attempt < 40 && out.length < 8 && own.length > 0; attempt++) {
    const values: Record<string, C> = { ...somewhere(names, random, "any") };
    const free = own[attempt % own.length] as string;
    for (let step = 0; step < 60; step++) {
      const at = values[free] as C;
      const y = work(f, values);
      if (!usable(y)) break;
      if (size(y) <= 1e-12 * parts(f, values)) {
        out.push({ ...values });
        break;
      }
      const h: C = [1e-6, 0];
      const slope = div(sub(work(f, { ...values, [free]: add(at, h) }), y), h);
      const move = div(y, slope);
      if (!usable(move)) break;
      values[free] = sub(at, move);
    }
  }
  return out;
}

/** Whether two equations, each written as something that is zero, have the same solutions. */
export function compareZeros(a: Node, b: Node): Match {
  const names = [...letters(b, letters(a))];
  const random = dice(11);
  const holds = (f: Node, points: Values[]): number => {
    const tried = points.filter((p) => usable(work(f, p)));
    return tried.filter((p) => size(work(f, p)) <= 1e-5 * parts(f, p)).length / tried.length;
  };
  const [inA, inB] = [zeros(a, names, random), zeros(b, names, random)];
  if (inA.length < 3 || inB.length < 3) return "unclear";
  const [ab, ba] = [holds(b, inA), holds(a, inB)];
  if (Number.isNaN(ab) || Number.isNaN(ba)) return "unclear";
  return ab === 1 && ba === 1 ? "same" : "different";
}
