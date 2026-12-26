# bangla-kit-banglish

## 0.1.1

### Patch Changes

- Updated dependencies [090f9bb]
  - bangla-kit@0.9.0

## 0.1.0

### Minor Changes

- 989b724: Banglish is read by the whole sentence. The new package `bangla-kit-banglish` has a 4.5 MB model that runs offline: "boi pore ghumabo" becomes বই পড়ে ঘুমাবো, and "kajer pore bari jabo" becomes কাজের পরে বাড়ি যাবো. Pass it to `banglishToBangla(text, { model })`. The MCP server uses it by itself. It knows 12,400 English words by how they sound (tiger টাইগার, cute কিউট). On 6,767 words of Wikipedia sentences that people wrote in Banglish, 87.5% are right, up from 79.6%. On 1,993 words of chat that an AI model wrote for the test, 96.3% are right, against 90.7% without the model. Verb forms such as ঘুমাবো and পাঠাচ্ছি and about 110 everyday chat words are now in the word list.

### Patch Changes

- Updated dependencies [989b724]
  - bangla-kit@0.8.0
