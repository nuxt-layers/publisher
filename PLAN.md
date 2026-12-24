# Plan

> **In short:** contract version 2 is implemented. The wider target in [CONTRACT.md](CONTRACT.md), marked **[T]**, is specified and not built.

## Done

- **Contract version 1, built test-first:** host-registered document types, the lifecycle, versions and history, addresses, listings and feeds, personal data, export and import, sites. Headless, with rich text from `rich-text`.
- **Alignment (contract version 2), one pull request per step:**
  1. Moved to `nuxt-layers`; documents follow ADR-0010; toolchain on Node 26.13.0, Corepack 0.36.0 and pnpm 12.16.1 (ADR-0013).
  2. Security decisions out: Authorisation's `decide` and the approvals process decide; Publisher asks.
  3. Moderation out: content from people who are not editors arrives as ordinary drafts.
  4. Delete, refused under a policy hold, and reading a document's addresses.
  5. One call composes Publisher (`composePublisher`), with fakes for tests and `examples/minimal-host` proving the 50-line budget (ADR-0012).
  6. `CONTRACT.md` stands alone, naming the layer that fills each service.

- **Repository preparation:** the target contract, declarations, instructions and shared files. Documentation only; nothing was built or verified.

## Next: build the target

Each step is test-first and compatible with version 2.

| Step | Contract | Waits on |
|---|---|---|
| 1. Toolchain sync to the current catalogue, lockfile and PostgreSQL 18 in CI | ADR-0013, §31 | Authorisation to run builds and tests |
| 2. Request receipts, error catalogue, type rechecks on publish, unchanged saves, paged lists | §7, §18, §20, §25 | Nothing |
| 3. Locale variants, cancel, rename, address release, eligibility, restrictions | §6, §7, §10, §11, §15 | Nothing |
| 4. Bounded maps, constraints, restricted types, visibility, current item | §5, §12 | Authorisation scopes, Media |
| 5. Contributions | §16 | Workflow and Media contracts |
| 6. Workbooks, whiteboards, import and export | §14, §17 | Export, for generated file formats only |
| 7. Collaborative authoring | §13 | Nothing |
| 8. Provider facets, reports, delivery evidence | §18, §30 | Search, Localisation, Integrations, Reporting, Comments Engine |

## Later

| Work | Waits on |
|---|---|
| Move redirects and sitemap entries out | `seo` |
| Store revisions as differences | A need shown by measurement |

## To reconcile

See [CONTRACT.md](CONTRACT.md) §35. In this repository: `docs/contracts.md` and `docs/threat-model.md` describe the implemented subset only, and the toolchain pins differ from `toolchain.json` until step 1.

## Decided

- No releases or tags until a beta; consumers follow `master`, and the package is `0.0.0`.
- Publisher knows nothing of where its services come from; the host fills each one in `composePublisher`.
- Addresses, listings, feeds, the HTTP API and `usePublisher()` stay in Publisher. There is no edit lock: `expectedVersion` refuses lost updates, and collaborative sessions merge. Export is data; generated file formats are the `export` layer's.
