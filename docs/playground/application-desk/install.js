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

$("share").addEventListener("click", async () => {
  const url = new URL("./", location.href).href;
  const text = "কম্পিউটার দোকানের রোজকার কাজের ফ্রি টুল, ইন্টারনেট ছাড়াও চলে।";
  try {
    if (navigator.share) return await navigator.share({ title: "BanglaDesk", text, url });
    await navigator.clipboard.writeText(`${text} ${url}`);
    $("share").textContent = "লিংক কপি হয়েছে";
    setTimeout(() => ($("share").textContent = "অন্য দোকানকে পাঠান"), 2000);
  } catch {
    // closed without sending
  }
});
