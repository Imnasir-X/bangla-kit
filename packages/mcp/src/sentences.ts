import type { BanglishModel } from "bangla-kit/banglish";

let model: Promise<BanglishModel | undefined> | undefined;

/**
 * The model that reads whole Banglish sentences, loaded when the first one comes in. The package it is
 * in is optional: without it the tool still works, one word at a time.
 */
export const sentenceModel = (): Promise<BanglishModel | undefined> =>
  (model ??= import("bangla-kit-banglish")
    .then((m) => m.loadBanglish())
    .catch((error: unknown) => {
      console.error("Banglish is read one word at a time, because the model did not load:", error);
      return undefined;
    }));
