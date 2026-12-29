---
"bangla-kit": minor
---

New `bangla-kit/orders` reads an order out of a customer's message. `readOrder("nam Rakib, basa 12 road 5 uttara dhaka, 01700000001, kalo panjabi 42 size, 1250 tk")` gives the name, phone, address, area, product and amount, from Bangla, Banglish or English. A field that is unclear, such as a phone number of 10 digits or a thana that four districts have, says so instead of guessing. On 101 new messages that we wrote ourselves, 21 of 606 fields were wrong without a warning. It has not been measured on a real shop's messages yet. **Beta**
