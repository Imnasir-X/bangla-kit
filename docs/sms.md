# How SMS are counted

A phone company charges for each part of a message, not for each message. `smsInfo` counts the parts,
`optimizeSms` looks for a cheaper text, and `checkSmsCampaign` does both for a whole list.

## Where 160 and 70 come from

One SMS carries 140 bytes, which is 1,120 bits.

| Alphabet | Bits for a character | In one SMS      | In each part of a longer message |
| -------- | -------------------: | --------------- | -------------------------------- |
| GSM-7    |                    7 | 1,120 / 7 = 160 | 153                              |
| UCS-2    |                   16 | 1,120 / 16 = 70 | 67                               |

A longer message is split. Each part then spends 6 bytes on a small header that tells the phone how to
join the parts again. That costs 7 characters in GSM-7 and 3 in UCS-2, which leaves 153 and 67.

GSM-7 is a fixed list of basic English letters, digits and signs. **One character outside that list
moves the whole message to UCS-2.** That can be a Bangla letter, ৳, an emoji or a curly quote that Word
typed. This is why an English message of 116 characters needs one SMS with "Tk" and two with "৳".

## What counts as a character

- Vowel signs and hasanta count on their own: ক্ষি is 4.
- An emoji counts as 2 or more.
- `^ { } \ [ ~ ] | €` count as 2 in GSM-7, and a pair is never split over two parts.

## What the cheaper text changes

Only signs, and only when that lowers the cost: ৳ becomes Tk, curly quotes and long dashes become plain
ones, and hidden characters and extra spaces go. Words, numbers and Bangla letters stay. A Bangla
message is always UCS-2, so for those the answer is usually "cut 8 characters", which a person must do.

## How a campaign is added up

- Cost of a row = parts x people x the price of that alphabet. The exact amounts are added first and
  rounded once at the end.
- Saving = the cost of the list as it is, minus the cost with the cheaper texts and without repeats.
- A repeat is the same message to the same number. `01712-345678` and `+8801712345678` are one number.
- A row with a wrong number or no message is left out of both totals, so it never adds to the saving.

## What it cannot know

- **Whether a number is in use.** It checks the form: 01, then 3 to 9, then eight digits.
- **Which operator a number is with today.** People can keep their number when they move.
- **How your provider counts and what it charges.** Most follow the standard above (3GPP TS 23.038 and
  23.040). Compare one invoice, and pass `limits` if yours differs.
