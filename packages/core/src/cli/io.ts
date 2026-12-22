export interface Io {
  out: (line: string) => void;
  err: (line: string) => void;
}
/** A mistake in the command, shown without a stack trace. */
export class UsageError extends Error {}
