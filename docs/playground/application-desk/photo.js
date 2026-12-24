// Job 3: a photo or signature in the exact pixels and KB that a form asks for.
import { toBanglaDigits } from "../lib/index.js";
import { $, num, val } from "./dom.js";

const canvas = $("canvas");
let image = null;
let imageUrl = "";
let saveUrl = "";
let at = { x: 0.5, y: 0.5 }; // the middle of the crop, as a part of the picture
let run = 0;
let opening = 0;
let timer;

const size = () => ({ w: num(val("p-w")), h: num(val("p-h")) });
const okSize = (n) => Number.isInteger(n) && n >= 10 && n <= 5000;

/** The part of the picture that fills the frame. */
function crop(w, h) {
  const zoom = Number($("p-zoom").value);
  const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight) * zoom;
  const cw = w / scale;
  const ch = h / scale;
  const inside = (mid, part, whole) => Math.min(Math.max(mid * whole, part / 2), whole - part / 2);
  const x = inside(at.x, cw, image.naturalWidth);
  const y = inside(at.y, ch, image.naturalHeight);
  at = { x: x / image.naturalWidth, y: y / image.naturalHeight };
  return { x: x - cw / 2, y: y - ch / 2, w: cw, h: ch, scale };
}

/** Make paper white and ink dark: phone pictures of a signature are grey. */
function whiten(ctx, w, h) {
  const data = ctx.getImageData(0, 0, w, h);
  const px = data.data;
  const light = [];
  for (let i = 0; i < px.length; i += 4)
    light.push(0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2]);
  const sorted = Float64Array.from(light).sort();
  // Most of the picture is paper, so the middle value is paper. The darkest 1% is ink.
  const paper = sorted[Math.floor(sorted.length / 2)] * 0.88;
  const ink = Math.min(sorted[Math.floor(sorted.length * 0.01)], paper - 1);
  for (let i = 0; i < light.length; i++) {
    const v = Math.min(Math.max((light[i] - ink) / (paper - ink), 0), 1);
    for (let c = 0; c < 3; c++) px[i * 4 + c] = px[i * 4 + c] * (1 - v) + 255 * v;
  }
  ctx.putImageData(data, 0, 0);
}

function draw(w, h) {
  const c = crop(w, h);
  // Halve large pictures step by step: one big jump makes a photo look rough.
  let source = image;
  let from = c;
  let sw = c.w;
  let sh = c.h;
  while (sw > w * 2 && sh > h * 2) {
    const step = document.createElement("canvas");
    step.width = Math.round(sw / 2);
    step.height = Math.round(sh / 2);
    const s = step.getContext("2d");
    s.imageSmoothingQuality = "high";
    s.fillStyle = "#fff";
    s.fillRect(0, 0, step.width, step.height);
    s.drawImage(source, from.x, from.y, from.w, from.h, 0, 0, step.width, step.height);
    source = step;
    sw = step.width;
    sh = step.height;
    from = { x: 0, y: 0, w: sw, h: sh };
  }
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#fff"; // JPG has no see-through parts
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(source, from.x, from.y, from.w, from.h, 0, 0, w, h);
  if ($("p-clean").checked) whiten(ctx, w, h);
  return c.scale;
}

const jpg = (quality) => new Promise((done) => canvas.toBlob(done, "image/jpeg", quality));

/** The best quality that fits. Sites count a KB as 1000 or 1024 bytes, so stay inside both. */
async function encode(max, min) {
  const most = max === null ? Infinity : max * 1000;
  const least = (min ?? 0) * 1024;
  let best = await jpg(0.92);
  if (best.size < least) best = await jpg(1);
  if (best.size <= most) return { blob: best, small: best.size < least };
  let low = 0.05;
  let high = 1;
  let fit = await jpg(low);
  if (fit.size > most) return { blob: fit, big: true };
  for (let i = 0; i < 8; i++) {
    const middle = (low + high) / 2;
    const blob = await jpg(middle);
    if (blob.size <= most) {
      low = middle;
      fit = blob;
    } else high = middle;
  }
  return { blob: fit, small: fit.size < least, rough: low < 0.4 };
}

async function make() {
  const me = ++run;
  const { w, h } = size();
  const max = num(val("p-max"));
  const min = num(val("p-min"));
  const ready = image && okSize(w) && okSize(h);
  $("photoOut").hidden = !ready;
  $("photoHint").hidden = ready;
  if (!ready) {
    $("photoHint").textContent = !image
      ? "ছবি আর মাপ দিলে এখানে দেখা যাবে।"
      : w === null || h === null
        ? "এবার চওড়া আর উঁচু কত পিক্সেল, লিখুন।"
        : "চওড়া আর উঁচু ১০ থেকে ৫০০০ পিক্সেলের মধ্যে লিখুন।";
    return;
  }
  const scale = draw(w, h);
  $("save").hidden = true;
  if (Number.isNaN(max) || Number.isNaN(min) || max === 0 || (max && min && min > max)) {
    $("photoSize").className = "sum warn";
    $("photoSize").textContent = "কেবির ঘর দুটি দেখুন।";
    $("photoNote").textContent = "";
    return;
  }
  const r = await encode(max, min);
  if (me !== run) return;
  const bad = r.big || r.small;
  const kb = Math.ceil(r.blob.size / 1000);
  $("photoSize").className = bad ? "sum warn" : "sum";
  $("photoSize").textContent = r.big
    ? `${toBanglaDigits(max)} কেবির মধ্যে আনা গেল না। মাপ বা কেবি আবার দেখুন।`
    : r.small
      ? `ছবিটা মাত্র ${toBanglaDigits(kb)} কেবি হলো, ${toBanglaDigits(min)} কেবির কম। ফরমে আরও বড় পিক্সেল চলে কি না দেখুন।`
      : `${toBanglaDigits(w)} × ${toBanglaDigits(h)} পিক্সেল, ${toBanglaDigits(kb)} কেবি`;
  $("photoNote").textContent =
    scale > 1.05
      ? "মূল ছবিটা ছোট, তাই ঝাপসা দেখাতে পারে। সম্ভব হলে বড় ছবি দিন।"
      : r.rough
        ? "কেবি অনেক কম, তাই ছবির মান কমেছে। ভালো করে দেখে নিন।"
        : "";
  if (bad) return;
  URL.revokeObjectURL(saveUrl);
  saveUrl = URL.createObjectURL(r.blob);
  $("save").href = saveUrl;
  $("save").download = `${$("p-clean").checked ? "signature" : "photo"}-${w}x${h}.jpg`;
  $("save").hidden = false;
}
const soon = () => {
  clearTimeout(timer);
  timer = setTimeout(make, 150);
};

async function open(file) {
  if (!file) return;
  const me = ++opening; // a newer file, or a new customer, stops this one
  const url = URL.createObjectURL(file);
  const next = new Image();
  next.src = url;
  try {
    await next.decode();
  } catch {
    URL.revokeObjectURL(url);
    if (me !== opening) return;
    $("photoError").hidden = false;
    $("photoError").textContent = "এই ফাইলটা খোলা যায়নি। JPG বা PNG ছবি দিন।";
    return;
  }
  if (me !== opening) return URL.revokeObjectURL(url);
  URL.revokeObjectURL(imageUrl);
  imageUrl = url;
  image = next;
  at = { x: 0.5, y: 0.5 };
  $("p-zoom").value = 1;
  $("photoError").hidden = true;
  make();
}

$("file").addEventListener("change", (e) => {
  open(e.target.files[0]);
  e.target.value = "";
});
for (const type of ["dragenter", "dragover"])
  $("drop").addEventListener(type, (e) => {
    e.preventDefault();
    $("drop").classList.add("over");
  });
for (const type of ["dragleave", "drop"])
  $("drop").addEventListener(type, () => $("drop").classList.remove("over"));
$("drop").addEventListener("drop", (e) => {
  e.preventDefault();
  open(e.dataTransfer.files[0]);
});
const BOXES = ["p-w", "p-h", "p-max", "p-min", "p-zoom", "p-clean"];
for (const id of BOXES) $(id).addEventListener("input", soon);

function move(dx, dy) {
  const c = crop(canvas.width, canvas.height);
  at.x -= dx / c.scale / image.naturalWidth;
  at.y -= dy / c.scale / image.naturalHeight;
  draw(canvas.width, canvas.height);
  soon();
}
canvas.addEventListener("pointerdown", (e) => canvas.setPointerCapture(e.pointerId));
canvas.addEventListener("pointermove", (e) => {
  if (!canvas.hasPointerCapture(e.pointerId)) return;
  const shown = canvas.width / canvas.clientWidth;
  move(e.movementX * shown, e.movementY * shown);
});
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
canvas.addEventListener("keydown", (e) => {
  const step = ARROWS[e.key];
  if (!step) return;
  e.preventDefault();
  move((step[0] * canvas.width) / 50, (step[1] * canvas.height) / 50);
});

/** Forget the picture. The size stays: the next customer often needs the same. */
export function reset() {
  opening++;
  URL.revokeObjectURL(imageUrl);
  URL.revokeObjectURL(saveUrl);
  imageUrl = saveUrl = "";
  image = null;
  canvas.width = canvas.height = 1;
  $("save").removeAttribute("href");
  $("p-clean").checked = false;
  $("photoError").hidden = true;
  make();
}
