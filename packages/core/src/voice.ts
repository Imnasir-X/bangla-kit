/**
 * Between spoken Bangla and exact data. A speech recogniser gives words, such as দেড় হাজার টাকা.
 * fromSpeech gives the amount, phone number, date or time in them. toSpeech does the opposite for a
 * text that is read aloud.
 */
export { fromSpeech } from "./from-speech.js";
export type { FromSpeechOptions, SpeechKind, SpeechResult, SpokenValue } from "./from-speech.js";
export { toSpeech } from "./to-speech.js";
