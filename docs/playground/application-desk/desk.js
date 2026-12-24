// Shows one job at a time and passes the customer from one job to the next. Nothing is stored,
// except the shop's own name and address, and only if the shop asks for it.
import * as bill from "./bill.js";
import { $ } from "./dom.js";
import * as form from "./form.js";
import "./install.js";
import "./land.js";
import * as papers from "./papers.js";
import * as photo from "./photo.js";

const views = [...document.querySelectorAll(".view")];

function go(first) {
  const id = location.hash.slice(1);
  const view = views.find((v) => v.id === id) ?? views[0];
  if (view.id === "form") form.fill(papers.fromPapers());
  if (view.id === "print") {
    const p = papers.fromPapers();
    const c = form.customer();
    bill.fill({ name: c.name || p.nameBn || p.name, phone: c.phone });
  }
  for (const v of views) v.hidden = v !== view;
  $("next").hidden = view.id === "home" || view.id === "land";
  if (first === true) return;
  scrollTo(0, 0);
  view.querySelector("h1").focus({ preventScroll: true });
}
addEventListener("hashchange", go);

$("toForm").addEventListener("click", () => {
  form.fill(papers.fromPapers(), true);
  location.hash = "form";
});
$("next").addEventListener("click", () => {
  if (!confirm("এই গ্রাহকের সব তথ্য মুছে নতুন করে শুরু করবেন?")) return;
  for (const job of [papers, form, photo, bill]) job.reset();
  $("paper").replaceChildren();
  scrollTo(0, 0);
});
// The browser may put old text back when someone returns to the page, so start clean.
addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
go(true);
