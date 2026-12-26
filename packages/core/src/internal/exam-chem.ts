/** Reads chemical formulas and reactions. */

const ELEMENTS = new Set(
  (
    "H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y " +
    "Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re " +
    "Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg " +
    "Cn Nh Fl Mc Lv Ts Og"
  ).split(" "),
);

export interface Formula {
  /** How it was written, without spaces and small signs. */
  text: string;
  atoms: ReadonlyMap<string, number>;
  charge: number;
}

function add(into: Map<string, number>, from: ReadonlyMap<string, number>, times: number): void {
  for (const [k, n] of from) into.set(k, (into.get(k) ?? 0) + n * times);
}

/** From text with ASCII digits, such as H2SO4, Ca(OH)2, CuSO4.5H2O, SO4^2- and Na+. */
export function readFormula(input: string): Formula | undefined {
  let text = input
    .replace(/\((?:s|l|g|aq)\)$/i, "")
    .replace(/[\s_{}]/g, "")
    .replace(/[*.](?=\d*[A-Z(])/g, "·");
  if (!/^[[(]?[A-Z]/.test(text) || text.length > 100) return undefined;
  let charge = 0;
  const end = /(?:\^\(?(\d*)([+-])\)?|\^\(?([+-])(\d+)\)?|([+-]))$/.exec(text);
  if (end) {
    charge = Number(end[1] || end[4] || 1) * ((end[2] ?? end[3] ?? end[5]) === "-" ? -1 : 1);
    text = text.slice(0, end.index);
  }
  const atoms = new Map<string, number>();
  for (const part of text.split("·")) {
    const [, times, body] = /^(\d*)(.*)$/.exec(part) as RegExpExecArray;
    const found = readPart(body as string);
    if (!found) return undefined;
    add(atoms, found, Number(times || 1));
  }
  return { text: text + (charge === 0 ? "" : `^${charge}`), atoms, charge };
}

function readPart(body: string): Map<string, number> | undefined {
  const stack = [new Map<string, number>()];
  const open: string[] = [];
  const piece = /([A-Z][a-z]?)(\d*)|([[(])|([\])])(\d*)|[-=≡]/y;
  while (piece.lastIndex < body.length) {
    const m = piece.exec(body);
    if (!m) return undefined;
    const top = stack.at(-1) as Map<string, number>;
    if (m[1]) {
      if (!ELEMENTS.has(m[1])) return undefined;
      top.set(m[1], (top.get(m[1]) ?? 0) + Number(m[2] || 1));
    } else if (m[3]) {
      stack.push(new Map());
      open.push(m[3]);
    } else if (m[4]) {
      if (open.pop() !== (m[4] === ")" ? "(" : "[")) return undefined;
      stack.pop();
      add(stack.at(-1) as Map<string, number>, top, Number(m[5] || 1));
    }
  }
  return stack.length === 1 && (stack[0] as Map<string, number>).size > 0 ? stack[0] : undefined;
}

export const sameAtoms = (
  a: ReadonlyMap<string, number>,
  b: ReadonlyMap<string, number>,
): boolean => a.size === b.size && [...a].every(([k, n]) => Math.abs((b.get(k) ?? 0) - n) < 1e-9);

export interface Reaction {
  /** How many of each formula there are on each side. */
  left: ReadonlyMap<string, number>;
  right: ReadonlyMap<string, number>;
  leftAtoms: ReadonlyMap<string, number>;
  rightAtoms: ReadonlyMap<string, number>;
  balanced: boolean;
}

/** From "2H2 + O2 → 2H2O". An equals sign is read as an arrow only when all terms are formulas. */
export function readReaction(input: string): Reaction | undefined {
  // What stands over the arrow, such as heat, is not a part of the reaction.
  const text = input.replace(/\s*(?:<=>|<->|⇌|⇄|⟶|→|=>|-+>|==+)(?:\[[^\]]*\])?\s*/g, "→");
  const sides = text.split(text.includes("→") ? "→" : "=");
  if (sides.length !== 2 || (!text.includes("→") && !/[A-Z][a-z]?\d/.test(text))) return undefined;
  const read = sides.map((side) => {
    const kinds = new Map<string, number>();
    const atoms = new Map<string, number>();
    let charge = 0;
    for (const term of side.split(/\s*\+\s*(?=\d*\s*[A-Z[(e])/)) {
      const m = /^\s*(\d+(?:\/\d+|\.\d+)?)?\s*(.+?)\s*[↑↓]?\s*$/.exec(term);
      if (!m) return undefined;
      const [top, bottom] = (m[1] ?? "1").split("/").map(Number) as [number, number?];
      const times = top / (bottom ?? 1);
      const electron = /^e(?:\^?\(?-\)?)?$/.test(m[2] as string);
      const f = electron
        ? { text: "e^-1", atoms: new Map<string, number>(), charge: -1 }
        : readFormula(m[2] as string);
      if (!f) return undefined;
      kinds.set(f.text, (kinds.get(f.text) ?? 0) + times);
      add(atoms, f.atoms, times);
      charge += f.charge * times;
    }
    return { kinds, atoms, charge };
  });
  const [l, r] = read;
  if (!l || !r) return undefined;
  return {
    left: l.kinds,
    right: r.kinds,
    leftAtoms: l.atoms,
    rightAtoms: r.atoms,
    balanced: sameAtoms(l.atoms, r.atoms) && Math.abs(l.charge - r.charge) < 1e-9,
  };
}

/** "times": the same reaction, but with other numbers in front that do not fit. */
export function compareReactions(a: Reaction, b: Reaction): "same" | "times" | "different" {
  const names = (m: ReadonlyMap<string, number>): string => [...m.keys()].sort().join(" ");
  if (names(a.left) !== names(b.left) || names(a.right) !== names(b.right)) return "different";
  const ratios = [
    ...[...a.left].map(([k, n]) => (b.left.get(k) as number) / n),
    ...[...a.right].map(([k, n]) => (b.right.get(k) as number) / n),
  ];
  return ratios.every((x) => Math.abs(x - (ratios[0] as number)) < 1e-9) ? "same" : "times";
}
