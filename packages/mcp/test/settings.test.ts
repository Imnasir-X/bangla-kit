import { describe, expect, it, vi } from "vitest";
import { settingsFrom } from "../src/settings.js";

describe("settings of the desktop extension", () => {
  const read = (work?: string, folder?: string) => {
    const warn = vi.fn();
    const options = settingsFrom({ BANGLA_KIT_WORK: work, BANGLA_KIT_FOLDER: folder }, warn);
    return { options, warned: warn.mock.calls.flat().join() };
  };

  it("loads everything when nothing is filled in", () => {
    for (const empty of [undefined, "", " ", "all", "${user_config.work}"])
      expect(read(empty, "${user_config.folder}")).toEqual({ options: {}, warned: "" });
  });

  it("reads the kind of work, however it is typed", () => {
    expect(read("Office").options).toEqual({ only: ["office"] });
    expect(read("bank, telco sms").options).toEqual({ only: ["bank", "telco", "sms"] });
    expect(read("shop, all").options).toEqual({});
  });

  it("goes on after a mistake, and reports it", () => {
    expect(read("shoop")).toEqual({ options: {}, warned: "Unknown kind of work: shoop" });
    expect(read("shoop, bank").options).toEqual({ only: ["bank"] });
  });

  it("adds the tool for files when there is a folder", () => {
    expect(read("", "/a b").options).toEqual({ files: "/a b" });
    expect(read("bank", "/a b").options).toEqual({
      only: ["bank", "convert_bijoy_file"],
      files: "/a b",
    });
  });
});
