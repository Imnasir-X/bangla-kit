import { GROUPS, SETS, type ServerOptions } from "./index.js";

/**
 * Read what a person typed in the settings of the Claude Desktop extension. A mistake must not stop the
 * server, because that person sees only "disconnected". What cannot be read is reported and left out.
 */
export function settingsFrom(
  env: Readonly<Record<string, string | undefined>>,
  warn: (message: string) => void,
): ServerOptions {
  const read = (name: string): string => {
    const value = env[name]?.trim() ?? "";
    return value.startsWith("${") ? "" : value; // Claude leaves this when the setting is empty
  };
  const known = new Set<string>([
    ...Object.keys(SETS),
    ...Object.keys(GROUPS),
    ...Object.values(GROUPS).flat(),
  ]);
  const words = read("BANGLA_KIT_WORK")
    .toLowerCase()
    .split(/[\s,]+/)
    .filter(Boolean);
  const wrong = words.filter((w) => w !== "all" && !known.has(w));
  if (wrong.length > 0) warn(`Unknown kind of work: ${wrong.join(", ")}`);
  const only = words.filter((w) => known.has(w));
  const files = read("BANGLA_KIT_FOLDER");
  return {
    // Whoever chose a folder wants the tool for it, whatever the kind of work is.
    ...(only.length > 0 &&
      !words.includes("all") && { only: files ? [...only, "convert_bijoy_file"] : only }),
    ...(files && { files }),
  };
}
