import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.doUnmock("bangla-kit-banglish");
  vi.resetModules();
  vi.restoreAllMocks();
});

it("loads the Banglish model once", async () => {
  const { sentenceModel } = await import("../src/sentences.js");
  const model = await sentenceModel();
  expect(model).toBeDefined();
  expect(await sentenceModel()).toBe(model);
});

it("goes on without the model when it does not load, and says so", async () => {
  vi.doMock("bangla-kit-banglish", () => ({
    loadBanglish: () => Promise.reject(new Error("gone")),
  }));
  const said = vi.spyOn(console, "error").mockImplementation(() => {});
  const { sentenceModel } = await import("../src/sentences.js");
  expect(await sentenceModel()).toBeUndefined();
  expect(said).toHaveBeenCalledOnce();
});
