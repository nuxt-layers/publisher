# Machine-assisted development instructions

Retrieve and apply the current accepted architecture instructions, development protocol and applicable accepted decisions and standards (entries *Architecture instructions*, *Development protocol* and the decision rows in [RESOURCES.md](RESOURCES.md)). Use the approved conceptual design and this repository's [CONTRACT.md](CONTRACT.md) to establish ownership, scope and interfaces. Consume other artefacts only through their published public contracts.

Work within the authorised scope; preserve unrelated work and report evidence, limitations and material decisions in the owning pull request. Do not execute tests or builds, merge protected branches, or change accepted architecture without explicit authorisation. Do not invent missing contracts or claim unverified functionality. Keep repository-specific instructions limited to genuine local requirements.

## Repository-specific requirements

### Purpose and boundaries

`@nuxt-layers/publisher` is a headless Nuxt 4 platform layer that publishes documents of types the host registers. [CONTRACT.md](CONTRACT.md) is the public contract and governs where `docs/contracts.md` differs: that file describes the implemented subset for maintainers. The design record is Publisher's conceptual design in the architecture repository (entry *Publisher conceptual design* in [RESOURCES.md](RESOURCES.md)). This repository is enough to work from; no earlier conversation is needed.

Publisher publishes only. It never stores site settings, files, names, permissions, approval policy or the site shell, and it decides nothing about risk, step-up or approvers. Text marked **[T]** in the contract is specified and not built: never describe it as working.

### Implementation responsibilities

Build a **[T]** feature contract and failing tests first. Anything specified but unbuilt in code calls `pending()` (`shared/pending.ts`); `tests/contracts.test.ts` fails while a call remains. Keep the published version 2 behaviour: new inputs are optional, and a breaking change raises the contract version and is stated in the changelog. No releases or tags while the platform is in development; the package is `0.0.0`.

### Contract obligations and conventions

- **The layer never names a document type.** Every type is the host's registration. No `page`, `post`, `review`, `menu`, `blog` or other type in `app/`, `server/` or `shared/`, outside comments. Reference types live in `examples/`; tests use `tests/support/types.ts`.
- **Headless.** No pages, routes, components, slots, styles or display wording; `app/` holds only `usePublisher()`.
- Every scoped query, port call and event names a site, which endpoints take only from the host's site resolver.
- Required ports fail closed. No implicit in-memory or file store, default type or default key.
- One state machine for every type; every action carries `expectedVersion` and is checked through `decide`. Approval is by exact digest.
- Only published documents are public; a draft without `view-draft` answers as a missing document.
- Formatted fields use `richTextSchema` from `rich-text`; other strings are plain; answers carry safe trees, never HTML.
- `shared/` imports only `zod` and `rich-text`. `server/internal` and `server/database` are private. Rows are parsed with contract schemas; SQL is parameterised.
- Events and logs carry identifiers, codes, counts and times only, written to the outbox with the change.
- Endpoints take the subject from the host's resolver, parse strictly, call server functions, never SQL, and are wrapped in `publisherHandler`. Export, import, erasure, maintenance and the relay are never endpoints.
- Reach other layers only through host-supplied ports; import no other `@nuxt-layers/*` package except `rich-text`, following `master`. The lockfile records its `codeload.github.com` tarball.
- Never edit a released migration; add one.
- Keep `CONTRACT.md`, `docs/contracts.md`, `docs/threat-model.md`, `STORAGE-REGISTER.md`, `capability.json`, `infrastructure-requirements.json` and `PLAN.md` in step with code.
- External links appear only in `RESOURCES.md`; `CHANGELOG.md` holds none. British English everywhere, including code. Behaviour and tests are the same on Windows, macOS and Linux (`tests/support/paths.ts`).

### Verification

Run these only with authorisation.

- Toolchain as pinned in `.node-version` and `package.json`; enable Corepack, then `pnpm install` and `pnpm dev:prepare`. Never add `prepare` or `postinstall`. Install scripts run only for `allowBuilds`. Never weaken `minimumReleaseAge`.
- `pnpm check` (type check and tests) after code changes. Database suites need `PUBLISHER_TEST_DATABASE_URL`, the admin URL of a disposable PostgreSQL.
- `pnpm build:playground`, `pnpm build:minimal-host`, `node scripts/smoke_minimal_host.mjs` (needs `MINIMAL_HOST_DATABASE_URL`) and `python3 scripts/check_budget.py` for composition.
- `python3 scripts/check_markdown.py` after documentation changes.
