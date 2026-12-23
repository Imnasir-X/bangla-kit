---
"bangla-kit": minor
---

New `verifyAmount(figure, words)` checks a figure against Bangla amount words. It strips ৳, Tk, BDT, টাকা, /= and /-, accepts Bangla or English digits, and compares exact integer poisha with `bigint`. A figure with more than two decimals is `unreadable`, unreadable words are never reported as a mismatch, and bad user text never throws.
