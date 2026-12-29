# Reading an order out of a message

A customer writes one messy message, and the shop has to type it into a courier's form. `readOrder` fills in the form:
name, phone, address, area, product and amount. It reads Bangla, Banglish and English, also mixed.

```ts
import { readOrder } from "bangla-kit/orders";

const order = readOrder(
  "vai amar nam Rakib Hasan, basa 12 road 5 sector 11 uttara dhaka. number 01700000001. kalo panjabi ta 42 size 1 ta nibo, 1250 tk cash on",
);
order.name.value; // "Rakib Hasan"
order.phone.value; // "01700000001"
order.address.value; // "basa 12 road 5 sector 11 uttara dhaka"
order.area; // { value: "Uttara, Dhaka", district: "Dhaka", place: "Uttara", sure: true, ... }
order.product.value; // "kalo panjabi 42 size 1 ta"
order.amount.value; // "1250"
order.ready; // true
```

**[Try it with your own message](https://imnasir-x.github.io/bangla-kit/order-reader/)**. The page works on a phone, and
nothing you paste is uploaded.

It works from lists and rules. There is no AI in it, no key and no internet, so the same message always gives the same
answer.

## When it is not sure

A wrong phone number or area sends the parcel to the wrong place, so check `sure` before you use a field. When it is
false, `why` says what is wrong and `others` has the other answers.

| The message says                      | What you get                                                      |
| ------------------------------------- | ----------------------------------------------------------------- |
| 0170000001                            | Phone `null`: "It has 10 digits, not 11"                          |
| 01700000001 / 01800000002             | The first number, not sure, with the second in `others`           |
| Kaliganj, with no district            | Not sure: four districts have a Kaliganj                          |
| Savar, Khulna                         | Not sure: the places are in different districts                   |
| 2 ta cap 850 tk                       | 850, not sure: it may be for one or for both. 1700 is in `others` |
| 300 advance bkash korsi, baki 650     | 650, not sure: part of it is already paid                         |
| Savar, Dhaka, and no house or village | The address, not sure: this is not enough for a parcel            |

`missing` lists what to ask the customer. `rest` has text that fits nowhere, which may be a note for the courier.
Every field also has `said`, the words of the message it came from.

## How it was tested

There are four sets of messages that we wrote with their answers and committed before the rules were changed for them.
Each score is from the first run on that set. After a run its mistakes were fixed, so the sets pass better today, and
only the first runs are fair. The commits of [pull request 38](https://github.com/Imnasir-X/bangla-kit/pull/38/commits)
show the order.

| First run on                        | Fields | Wrong, with no warning |
| ----------------------------------- | -----: | ---------------------: |
| 99 messages, for the first version  |    594 |              20 (3.4%) |
| 45 harder messages, after the fixes |    270 |              18 (6.7%) |
| 50 messages, after those fixes      |    300 |               6 (2.0%) |
| 101 messages, the largest set       |    606 |              21 (3.5%) |

The last set, field by field:

| Field   | Right and sure | Right to ask | Wrong, but it asks | Not found | Wrong and sure | Not in the message |
| ------- | -------------: | -----------: | -----------------: | --------: | -------------: | -----------------: |
| Name    |             84 |            5 |                  5 |         3 |              1 |                  3 |
| Phone   |             97 |            3 |                  0 |         0 |              0 |                  1 |
| Area    |             86 |            9 |                  0 |         0 |              1 |                  5 |
| Address |             36 |           49 |                  0 |         0 |             12 |                  4 |
| Product |             86 |            3 |                  4 |         1 |              5 |                  2 |
| Amount  |             56 |           11 |                  0 |         2 |              2 |                 30 |

"Right to ask" is a field that the message leaves unclear, or a right answer that it asks you to confirm. Many of the
addresses are there because the message only names a thana.

The address was the weak field: most of the 12 had the right place with a word too many, such as the customer's name.
Since that run it also asks when a word only stood next to a place, when no known place, house or road is in it, and
when the area is not clear. So it asks about addresses more often now.

In all four sets, every phone number it gave is in the message. In one message it was sure about the right one of two
numbers where we had marked the message as unclear, and that counts as a mistake above.

We also ran it on 900 chat lines that are not orders. That is how we learned that চাকরি sounds like Chakaria and তালা is
a lock. A place that only sounds close is now never sure without a second place that agrees.

**What this does not show.** It has not been measured on a real shop's inbox. An AI model wrote the messages, and the
same model wrote the rules. The wording follows what shops and order bots show in public, but real people will write
things that nobody here thought of. No Bangla speaker has checked the answers yet. The messages are in
[packages/core/test/orders](../packages/core/test/orders), with made up people and numbers.

If you run a shop, the most useful thing you can send is a message that came out wrong, with the name, number and address
changed: [open an issue](https://github.com/Imnasir-X/bangla-kit/issues).

## Where it fails

- **One message, one order.** A whole chat, or two customers in one message, gets mixed up. More than 4,000 characters
  is refused.
- **"The same as before".** It cannot know the last address, or which picture "this one" is.
- **Names nobody listed.** With no "nam" in front, an unusual name can be taken for the product, or the other way round.
- **Goods nobody listed.** It knows about 250 words for goods. Others are found by "2 ta" or "product:", and otherwise it
  asks.
- **Amounts with no taka and no "total".** "Shutki 500g, 1700" gives no amount.
- **City neighbourhoods.** The thanas of the big cities and about 100 well-known neighbourhoods are in, but the list is
  not complete. Villages and unions stay in the address as they were written.
- **It does not check that an address exists**, that a number is in use, or that a customer is honest.

## What couriers ask for

Published clients for the big couriers' own services show the same few fields: a name, a phone number of 11 digits, an
address and the cash to collect. One of them limits the address to between 10 and 220 characters, another to 250. Pathao
and RedX also want their own code for the area, which this does not give: use `district` and `place` to find it in their
list.

## What else there is

- [bangla-order-parser](https://github.com/abusamet/bangla-order-parser) (Python, MIT) also reads Bangla and Banglish
  orders. It adds payment method, colours and sizes, and writes the questions to send back. By its own guide it knows 22
  areas and districts, and gives no field for the product. This one knows all 64 districts, the 503 upazilas and the
  city thanas, gives the product, and says when a field is unclear.
- [bd-address-parser](https://github.com/saizul/bd-address-parser) (MIT) splits an address into house, road and area.
- [ai-bangladesh-address-parser](https://www.npmjs.com/package/ai-bangladesh-address-parser) (not open source) also
  reads only the address, and needs Python.

### Next to bangla-order-parser

We ran version 0.1.0 of it on the same 101 messages, on the fields that both read. These are our messages and our
answers, so expect them to suit our reader. Ours is the first run, before anything was fixed. A right value counts here
whether or not the reader asks you to check it.

| Field                               | In the message | bangla-kit right | wrong | bangla-order-parser right | wrong |
| ----------------------------------- | -------------: | ---------------: | ----: | ------------------------: | ----: |
| Phone                               |             99 |               98 |     0 |                        99 |     0 |
| Name                                |             98 |               89 |     6 |                        23 |     5 |
| Amount                              |             68 |               66 |     0 |                        49 |     1 |
| District, all                       |             93 |               93 |     0 |                        38 |     2 |
| District, only the 12 that it lists |             41 |               41 |     0 |                        38 |     0 |
| House, road or village              |             40 |               39 |     1 |                         8 |    10 |

The rest were not found. It lists every amount it sees and does not say which one to collect, so the right one anywhere
in its list counts.

**Where it does better.** It gave the first number of the one message with two, and ours asked. It gives the count,
colours, sizes and payment method as fields of their own, where this reader leaves them inside the product or drops
them. It writes the questions to send back to the customer. It is Python, and this reader is not in our Python package.

We did not run the other two.
