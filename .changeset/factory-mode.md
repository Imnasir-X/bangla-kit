---
"bangla-kit": minor
---

New `bangla-kit/factory` turns what a garment factory owner said into entries. `readFactory("শেফালিরে দের হাজার টেকা এডভান্স দিছি", { workers })` gives an advance of 1,500 for that worker. It reads attendance, pieces, advances, wages, overtime, expenses and money received, repairs misheard and regional number words, matches names only to your own list of workers, and asks when a word beside the number looks wrong. On the last 250 lines that we wrote ourselves and kept apart, 221 of 246 numbers were right, 21 were asked about and 4 were wrong without a question. It has not been tested on real owners' voices yet. **Beta**

`fromSpeech` in `bangla-kit/voice` is no longer sure about দের হাজার, সারে তিন হাজার and সাত হাজার আষ্টশো. It gives the likely amount in `others`.
