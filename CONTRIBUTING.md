# Contributing

Thanks for helping make Bangla right in software.

1. Fork and clone, then `pnpm install` (Node 20 or newer, pnpm 9).
2. Write the test first in `packages/core/test`. Every word change needs a source (Bangla Academy dictionary or a published style guide).
3. `pnpm lint && pnpm typecheck && pnpm test && pnpm build` must pass. Keep line coverage at 100%.
4. If you change names, SMS, Bijoy, Office files, numbers, phone or NID, change the Python, PHP and Java
   versions too. They share the test cases in `spec/`:
   - `npx vitest run spec -u` writes the cases and each version's `data.json` again from TypeScript.
   - `python -m unittest discover -s tests` in `packages/python`, `composer test` in the main folder, and
     `mvn test` in `packages/java` must all pass.
5. Run `pnpm changeset` and describe the change.
6. Open a pull request. Keep the core free of runtime dependencies.

Changes to `WORDS_0_99` must update `packages/core/test/fixtures/words-0-99.json` and be confirmed by a second native speaker in the PR.
