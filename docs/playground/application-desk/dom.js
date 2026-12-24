// Small helpers shared by the desk's jobs. Text always goes in as text, never as HTML.
import { toEnglishDigits } from "../lib/index.js";

export const $ = (id) => document.getElementById(id);

export function el(tag, props = {}, ...children) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}

/** What is typed in a box, without spaces around it. */
export const val = (id) => $(id).value.trim();

/** A number from a box, in Bangla or English digits. Null when it is empty, NaN when it is wrong. */
export function num(text) {
  const t = toEnglishDigits(text).replace(/[,\s]/g, "");
  if (!t) return null;
  return /^\d{1,9}(\.\d{1,4})?$/.test(t) ? Number(t) : NaN;
}

/** Today in Bangladesh, as YYYY-MM-DD. */
export const today = () => new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 10);

/** 2026-12-24 as 24/12/2026. */
export const slashes = (iso) => iso.split("-").reverse().join("/");

/** A list row with a value and a button that copies it. */
export function copyRow(label, text) {
  const button = el("button", { type: "button", textContent: "কপি" });
  button.setAttribute("aria-label", `${label} কপি করুন`);
  const value = el("b", {}, text);
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      getSelection().selectAllChildren(value);
      document.execCommand("copy");
    }
    button.textContent = "কপি হয়েছে";
    setTimeout(() => (button.textContent = "কপি"), 1500);
  });
  return el("li", {}, el("div", {}, el("small", {}, label), value), button);
}

/** Print one sheet and nothing else on the page. */
export function printSheet(...content) {
  $("paper").replaceChildren(el("div", { className: "sheet" }, ...content));
  window.print();
}

/** A group of buttons where one or more can be on. */
export function choices(box, options, isOn, pick) {
  const draw = () => {
    for (const [i, [id]] of options.entries())
      box.children[i].setAttribute("aria-pressed", String(isOn(id)));
  };
  box.replaceChildren(
    ...options.map(([id, name]) => {
      const b = el("button", { type: "button", textContent: name });
      b.addEventListener("click", () => {
        pick(id);
        draw();
      });
      return b;
    }),
  );
  draw();
  return draw;
}
