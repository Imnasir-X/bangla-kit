// Puts BanglaDesk on the computer: works without internet, and opens from its own icon.
import { $ } from "./dom.js";

let ask;
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  ask = e;
  $("install").hidden = false;
});
addEventListener("appinstalled", () => ($("install").hidden = true));
$("install").addEventListener("click", async () => {
  $("install").hidden = true; // the browser allows each question once
  await ask.prompt();
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker
    .register("../desk-sw.js")
    .then(() => navigator.serviceWorker.ready)
    .then(() => ($("offline").hidden = false))
    .catch(() => {}); // the desk still works, only not without internet
}
