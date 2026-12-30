---
"bangla-kit": minor
---

New `bangla-kit/factory` turns what a garment factory owner said into entries. `readFactory("শেফালিরে দের হাজার টেকা এডভান্স দিছি", { workers })` gives an advance of 1,500 for that worker. It reads attendance, pieces, advances, wages, overtime, expenses and money received, repairs misheard and regional number words, matches names only to your own list of workers, and asks when a word beside the number looks wrong. It leaves out money that was only asked for, promised or is still owed. Several texts of one recording can vote. It knows what small speech models write for everyday words, such as চায়ের ঘণ্টা for চাইর ঘণ্টা and আইস for আইজ. On the last 600 lines that we wrote ourselves and kept apart, 576 of 619 numbers were right, 41 were asked about and 2 were wrong without a question. Whole lines: 453 right, 128 asked about and 19 wrong without a question. It has not been tested on real owners' voices yet. **Beta**

`fromSpeech` in `bangla-kit/voice` is no longer sure about দের হাজার, সারে তিন হাজার and সাত হাজার আষ্টশো. It gives the likely amount in `others`.
