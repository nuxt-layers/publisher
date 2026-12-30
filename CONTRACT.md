# Publisher Public Contract

> **In short:** everything needed to install, compose, consume, implement or substitute `@nuxt-layers/publisher` without reading its source. Publisher keeps documents of the types a host registers, versions them, approves, publishes, addresses and withdraws them. It draws nothing and decides nothing about who may act.

## 1. Status and how to read this contract

This is the approved **target** contract at compatibility version 2. Part of it is implemented; part is not. Nothing here claims acceptance, operational readiness or release.

| Mark | Meaning |
|---|---|
| no mark | Implemented in this repository today (not yet accepted or released) |
| **[T]** | Target: specified, not implemented. Do not rely on it at run time; build against a test substitute (§33) |

A **[T]** section heading covers everything in the section. A consumer must treat an absent target operation as unavailable and must never imitate it. Where this contract and `docs/contracts.md` differ, this contract governs: the latter describes the implemented subset for maintainers.

| Fact | Value |
|---|---|
| Artefact | `publisher`, platform capability, headless |
| Package | `@nuxt-layers/publisher`, version `0.0.0`, unreleased |
| Capability | `PublisherService`, compatibility version 2 (`PUBLISHER_CONTRACT_VERSION`) |
| Governed by | The Publisher conceptual design and the architecture standards named in [RESOURCES.md](RESOURCES.md) |

## 2. Purpose, ownership and boundaries

Publisher answers one question: **which version of which document is published at which address, for whom, now?**

| Publisher owns | Owned elsewhere (Publisher holds at most an opaque reference) |
|---|---|
| Registered type validation; documents, locale variants, immutable revisions and digests | What a document type is: the host or a kit declares it |
| Lifecycle, schedules, actual exposure, canonical and former addresses, redirects, backlinks | Business facts a document describes: their domain owners |
| Collaborative sessions, checkpoints, workbook and whiteboard validation and calculation **[T]** | Editing screens: Content Editor, Page Builder, the host |
| Approval *association* with an exact revision | Approval procedure and decision: Workflow |
| Contribution intake receipts **[T]** | Uploads and asset eligibility: Media. Bytes: Storage |
| Enforcement of restrictions, holds and retention on its records | The decisions: Privacy, Legal Compliance, Moderation, Content Security |
| Its receipts, outbox events, error definitions, permission names, settings declarations | Grants and assurance: Authorisation. Identity: Authentication and Identity. Evidence custody: Audit |
| Source projections for discovery **[T]** | Indexes: Search. Crawler metadata: SEO. Taxonomy: Metadata. Names: Profile. Translation: Localisation. External delivery: Integrations |

Publication never activates a law, contract, entitlement or consent. Publisher never stores files, names, permissions, approval policy, site settings or the site shell, and sends no mail.

## 3. Install and compose

### 3.1 Package

```json
"@nuxt-layers/publisher": "github:nuxt-layers/publisher#master"
```

`extends: ['@nuxt-layers/publisher']` in `nuxt.config.ts`. Peer: Nuxt 4. Storage: PostgreSQL 18 (§31). The lockfile must record `@nuxt-layers/rich-text` as its `codeload.github.com` tarball.

| Entry point | Holds |
|---|---|
| `.` | The Nuxt layer: server functions and `composePublisher` (auto-imported in server code), the HTTP API, `usePublisher()` |
| `./contracts` | Every type, schema, constant and pure helper. Imports only `zod` and `@nuxt-layers/rich-text` |
| `./examples` | Example type declarations; never registered by the layer |
| `./testing` | `createPublisherFakes()`; refused outside tests |

No other path is public.

### 3.2 Composition

One server plugin, one call. The host supplies values and bindings only; it implements no Publisher rule. The whole integration stays within 50 lines (`examples/minimal-host` uses 17).

```ts
export default defineNitroPlugin(async () => {
  const { tasks } = await composePublisher({
    pool,                       // pg pool, runtime role
    types: [postsType],         // the host's declarations (§5)
    resolveCaller,              // event → caller | null
    resolveSite,                // event → site id | null
    decide,                     // (subject, action, resource) → { allowed, reason? }
    publish: events => bus.publish(events), // optional
  })
  scheduler.add(tasks)
})
```

```ts
interface PublisherOptions {
  pool: PostgresPoolLike                       // required
  types: readonly PublisherTypeDeclarationInput[] // required; no default type
  resolveCaller(event: unknown): PublisherCaller | null | Promise<PublisherCaller | null> // required
  decide: PublisherAccessDecision['decide']    // required
  resolveSite?(event: unknown): string | null | Promise<string | null> // required for the HTTP API
  migrationPool?: PostgresPoolLike
  schema?: string                              // default 'publisher'
  runtimeRole?: string
  approval?: PublisherApproval                 // required by approval types
  policy?: PublisherPolicy
  assets?: PublisherAssetResolver
  titleTemplate?: PublisherTitleTemplate
  now?(): Date | string                        // default: system clock
  publish?(events: readonly PublisherEvent[]): Promise<void>
  // [T] all optional; each is required by the features named in §23
  resolveScope?(siteId: string): Promise<PublisherScope | null>
  media?: PublisherMediaPort
  gates?: readonly PublisherGatePort[]
  contributions?: PublisherContributionProcedure
  audit?: PublisherAuditPort
  configuration?: PublisherConfigurationPort
  diagnostics?: PublisherDiagnosticsPort
  bylines?: PublisherBylinePort
  vocabulary?: PublisherVocabularyPort
  fileGenerator?: PublisherFileGenerator
  settings?: Partial<PublisherSettings>        // host-fixed values (§24)
}
declare function composePublisher(options: PublisherOptions): Promise<PublisherComposition>
interface PublisherComposition {
  tasks: PublisherTask[]
  readiness?: PublisherReadiness               // [T]
}
interface PublisherTask { name: string; every: string; run(): Promise<unknown> }
interface PublisherReadiness {                 // [T] no secrets, no content
  modes: Record<'publication' | 'scheduling' | 'approval' | 'collaboration' | 'contributions'
    | 'structured-export' | 'restricted-types', 'ready' | 'degraded' | 'unavailable' | 'not-selected'>
  ports: readonly { name: string; state: 'ready' | 'unavailable' | 'not-selected' }[]
}
interface PostgresPoolLike {
  query(text: string, values?: readonly unknown[]): Promise<unknown>
  connect(): Promise<unknown>
}
```

```ts
interface PublisherSettings {                      // [T] keys and ranges in §24
  'api.enabled': boolean; 'publication.defaultLocale': Locale; 'publication.defaultVisibility': 'private' | 'public'
  'collaboration.autosaveIdleMs': number; 'collaboration.autosaveMaxMs': number
  'collaboration.checkpointRetentionDays': number; 'collaboration.participantLimit': number
  'limits.snapshotBytes': number; 'limits.batchItems': number; 'limits.pageSize': number
  'maintenance.intervalSeconds': number; 'maintenance.receiptRetentionDays': number
}
declare class PublisherCompositionError extends Error { constructor(port: string, detail?: string); readonly port: string }
declare class PublisherFailure extends Error { constructor(code: string, reason?: string)
  readonly code: string; readonly reason?: string }   // codes and reasons in §20
```

`composePublisher` runs Publisher's append-only migrations (once, even when instances race) and checks the composition. A missing required port throws `PublisherCompositionError { port: string }`; stored documents of an unregistered type, or a declared rule that cannot be enforced, fail start-up. Nothing falls back: there is no in-memory or file store, default type or default key. Calling it again replaces the composition.

## 4. Common types and rules

```ts
type PublisherId = string       // lower-case UUIDv7: documents, people, events, work, receipts
type CorrelationId = string     // any lower-case RFC 9562 UUID, issued by the host
type Instant = string           // ISO 8601 UTC, e.g. '2026-11-05T14:30:00.000Z'
type SiteId = string            // /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/
type TypeKey = string           // /^[a-z][a-z0-9-]{0,39}$/
type Locale = string            // BCP 47, at most 35 characters
type Digest = string            // lower-case hexadecimal SHA-256
type RequestId = string         // [T] 1–128 printable ASCII characters
interface PublisherSubject { identityId: PublisherId; readonly [key: string]: unknown }
interface PublisherCaller { tenantId: string | null; subjectId: PublisherId | null; readonly [key: string]: unknown }
interface PublisherScope { installationId: string; tenantId: string; ownerGroupId: string } // [T]
```

- A **subject** comes only from the host's resolver (`subjectId` becomes `identityId`; everything else passes to `decide` untouched). Never from a request body, query or client state.
- A **site** is the boundary of isolation. Every scoped function, port call and event names it; endpoints take it only from `resolveSite`. Nothing crosses sites: elsewhere a document is as missing as one that never existed.
- **[T]** A site is bound to one installation, tenant and owner group by `resolveScope`, which only a trusted site authority may answer. With it, every record carries that scope and every operation checks it. Without it, the site alone isolates, and the features needing tenant or owner group (§23) fail composition. A document may name a narrower `ownerGroupId` at creation only where `decide` allows that group. Scope, site, type and id never change.
- **Text** is NFC, trimmed, with no control, format or private-use characters. Every string and array in a declaration is bounded. Unknown fields are refused, never ignored or truncated.
- **Canonical JSON** sorts object keys; a revision digest is SHA-256 of the canonical JSON of the document's id, type, version and content.
- **Time** comes from the composed clock. A clock that throws or answers anything but a valid instant makes the operation `unavailable`.

## 5. Document types

The layer registers none. A type is the host's or a kit's strict declaration, checked at start-up; adding one never changes the layer.

```ts
interface PublisherTypeDeclarationInput {
  type: TypeKey
  label: { one: string; many: string }              // ≤60 each
  fields: z.ZodObject                               // strictObject; bounded throughout
  address: { kind: 'none' } | { kind: 'path'; base: '' | SitePath; pattern: 'slug' | 'date-slug' }
  listing?: { listable: boolean
    order?: PublisherOrder | readonly PublisherOrder[]  // [T] array: allowed sorts, first is default
    filterable?: string[] }                             // ≤10 top-level string, enum or array fields
  lifecycle?: { approval?: boolean; scheduling?: boolean }
  personalData?: { subjectField: string; consentField: string; retentionDays: number } | null // 30–2190
  // [T] every member below is optional; a declaration without them behaves as before
  definitionVersion?: number                        // default 1
  messageKey?: string                               // display name reference
  attachments?: Record<string, readonly ('image' | 'document' | 'audio' | 'video')[]> // field → classes
  audience?: 'public' | 'restricted'                // default 'public'
  constraints?: readonly PublisherConstraint[]
  contribution?: { field: string }                  // one list field
  gates?: readonly PublisherGate[]                  // mandatory external decisions
  disclosure?: Record<string, 'public' | 'administrative'> // per top-level field; default 'public'
  search?: { searchable?: string[]; facetable?: string[] }
  content?: 'fields' | 'workbook' | 'whiteboard'    // default 'fields' (§14)
}
type SitePath = string   // /^\/(?!\/)[A-Za-z0-9\-._~/%]*$/, no '..', ≤512; a base has no trailing '/'
type PublisherOrder = 'published-desc' | 'published-asc' | 'title-asc' | 'updated-desc'
type PublisherGate = 'privacy' | 'legal-compliance' | 'content-security' | 'moderation' | 'entitlement'
type PublisherConstraint =
  | { kind: 'same-owner-scope'; fields: readonly string[] }
  | { kind: 'unique-items'; list: string; by: string }
  | { kind: 'member-reference'; field: string; list: string; by: string }
  | { kind: 'publication-cardinality'; list: string; min: number }
  | { kind: 'exclusive-period'; field: string; days: number; startsOn:
      'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday' }
declare function definePublisherDocumentType<const D extends PublisherTypeDeclarationInput>(d: D): D
declare function buildPublisherRegistry(d: readonly PublisherTypeDeclarationInput[]): PublisherRegistry
```

Refused at start-up: an invalid or duplicate declaration; non-strict or unbounded `fields`; more than 20 formatted fields; a named field that is missing or the wrong shape; **[T]** a constraint that cannot be enforced, a restricted type with a path address or public search fields, or a feature whose ports are not composed.

```ts
type PublisherTypeDeclaration = Required<Pick<PublisherTypeDeclarationInput, 'type' | 'label' | 'fields' | 'address'>>
  & PublisherTypeDeclarationInput                  // every default filled in
  & { jsonSchema: object; richTextFields: { path: string; profile: 'inline' | 'block' | 'document'; max: number }[] }
type PublisherRegistry = ReadonlyMap<TypeKey, PublisherTypeDeclaration>
type PublisherPermissionAction = 'view-draft' | 'edit' | 'publish' | 'delete'
  | 'operate' | 'report' | 'read' | 'contribute' | 'contribution-own' | 'include'   // [T] after 'delete'
```

Rules:

- Formatted fields are `richTextSchema({ profile, max })` (§8). Every other string is plain.
- **[T]** A field may be a bounded keyed map: a key pattern, a maximum entry count and a bounded value schema (a `z.record` with all three). Unbounded records stay refused.
- Limits: at most 200 type fields, nesting 32, 2 MiB per revision snapshot, 200 attachments and 200 outgoing links per revision; a declaration may raise one bounded list of asset references to 500 **[T]**.
- Scheduled publication, restore, import and collaborative commit run the same schema and constraints as a save. **[T]** (today publishing does not re-run the schema).
- Stored revisions keep the content and `definitionVersion` they were saved with; they are rechecked when published or restored.

Constraints **[T]**:

| Constraint | Rule | Refused as |
|---|---|---|
| `same-owner-scope` | Named asset references resolve through Media to the document's installation, tenant and owner group | `invalid-reference` |
| `unique-items` | No two entries of the list share the named reference | `validation-failed` |
| `member-reference` | The optional field equals an entry of the list | `invalid-reference` |
| `publication-cardinality` | Minimum size at submission, scheduling and publication (drafts may be smaller) | `validation-failed` |
| `exclusive-period` | The field is `{ startDate: 'YYYY-MM-DD'; zone: string }`; the period is `days` calendar days from local midnight on `startsOn`, half-open. At most one published or scheduled document per site, owner group, locale and type covers an instant, decided atomically | `invalid-time`, `period-occupied` |

## 6. Documents and versions

```ts
type PublisherStatus = 'draft' | 'in-review' | 'scheduled' | 'published' | 'archived'
interface PublisherContent {
  locale: Locale
  title: string                    // 1–200
  summary: string | null           // ≤500
  fields: Record<string, unknown>  // parsed by the type's schema
  slug: string | null              // required for addressed types, else refused
  addressDate: string | null       // 'YYYY-MM-DD'; date-slug; defaults to first publication date
  authors: PublisherId[]           // ≤20 identity identifiers
}
type PublisherContentInput = Pick<PublisherContent, 'locale' | 'title' | 'fields'> & Partial<PublisherContent>
interface PublisherDocument extends PublisherContent {
  id: PublisherId; siteId: SiteId; type: TypeKey
  path: SitePath | null; status: PublisherStatus
  version: number; latestVersion: number
  publishedVersion: number | null; reviewVersion: number | null
  publishAt: Instant | null; unpublishAt: Instant | null
  createdAt: Instant; updatedAt: Instant; publishedAt: Instant | null
  // [T] optional in every answer
  ownerGroupId?: string
  sourceLocale?: Locale            // set on a translated variant
  translationStale?: boolean
  restricted?: boolean             // a current restriction withholds exposure
  digest?: Digest
  provenance?: PublisherProvenance
  createdBy?: PublisherId
  sourceVersion?: number           // revision a translated variant came from
}
interface PublisherProvenance {    // [T]
  origin: 'authored' | 'imported' | 'generated' | 'translated'
  sourceOwner?: string; sourceRef?: string; sourceRevision?: string; sourceDigest?: Digest
  rights?: string; licence?: string
}
interface PublisherVersion {
  documentId: PublisherId; version: number; savedAt: Instant; savedBy: PublisherId | null
  restoredFrom: number | null; digest: Digest
  locale?: Locale; revisionId?: PublisherId; definitionVersion?: number; formatVersion?: 1 // [T]
  redacted?: boolean               // [T] content removed by erasure; the digest no longer verifies
}
```

- Every saved revision is immutable and numbered from 1. **[T]** A save whose canonical content is unchanged returns the current version and creates none (today every save creates a version).
- A published document may hold a newer private revision. Readers see only `publishedVersion`; `status` stays `published`.
- **[T] Locale variants.** A document has one variant per locale, each with its own status, versions, approval, schedule, exposure and address; `locale` on a command or query selects it. Omitted, it means the source variant. An existing single-language document is a document with one source variant; separately created translations stay separate documents. A translated variant records the source revision it came from; a later source change sets `translationStale` and publishes nothing. A reader gets the requested eligible locale, then the configured eligible fallback, else absence.

## 7. Lifecycle

One state machine for every type (`PUBLISHER_TRANSITIONS`). Every action on an existing document carries `expectedVersion`, the newest version the caller saw, and is authorised again when performed.

| Action | Permission | From → to | Rules |
|---|---|---|---|
| create | `edit` | → `draft` | Version 1 |
| `save` | `edit` | `draft`, `in-review`, `scheduled` → `draft`; `published` → `published` | Cancels a review or schedule; never changes the public revision |
| `submit` | `edit` | `draft` → `in-review`; `published` → `published` | Approval types only |
| `withdraw` | `edit` | `in-review`, `scheduled` → `draft` | Cancels the request and schedule; does not unpublish |
| `publish` | `publish` | `draft`, `in-review` → `published` or `scheduled`; `published` → `published` | §9, §10. Atomically moves the public pointer, address, links, receipt and event; keeps the first publication time |
| `unpublish` | `publish` | `published` → `draft` | With `acknowledgedLinks` |
| `archive` | `publish` | any but `archived` → `archived` | With `acknowledgedLinks`; no editing until reopened |
| `reopen` | `edit` | `archived` → `draft` | Never restores exposure |
| `restore` | `edit` | as `save` | New revision from an earlier one; inherits no approval |
| `cancel-schedule` **[T]** | `publish` | `scheduled` → `draft`; a published document keeps its exposure | Cancels a pending publication or expiry |
| `rename` **[T]** | `publish` | `published` → `published` | Only when `latestVersion === publishedVersion`: saves and publishes a new revision differing only in `slug` or `addressDate`, leaving a redirect. Approval types: `review-required` (save, submit and publish instead) |
| `release-address` **[T]** | `publish` | unchanged | Removes one former address so another document may use it; needs the current `impactRevision` |

Delete is separate (§7.2). An action not allowed from the current status is `conflict`, `invalid-transition`. A stale version is `conflict`, `version-stale`.

### 7.1 Action requests

```ts
type PublisherActionRequestInput =
  & { expectedVersion: number
      locale?: Locale; requestId?: RequestId; impactRevision?: string }   // [T]
  & ( { action: 'save'; content: PublisherContentInput }
    | { action: 'submit' | 'withdraw' | 'reopen' }
    | { action: 'publish'; publishAt?: Instant | null; unpublishAt?: Instant | null
        publishLocal?: LocalTime; unpublishLocal?: LocalTime }           // [T]
    | { action: 'unpublish' | 'archive'; acknowledgedLinks: number }
    | { action: 'restore'; version: number }
    | { action: 'cancel-schedule' }                                      // [T]
    | { action: 'rename'; slug: string; addressDate?: string }           // [T]
    | { action: 'release-address'; path: SitePath } )                    // [T]
interface LocalTime { local: string; zone: string; offset?: string }     // [T] IANA zone
```

A local time that does not exist, or is ambiguous without an `offset`, is `invalid-time`. Instant and local forms are exclusive.

### 7.2 Delete

`deletePublisherDocument` removes the document, every revision, link, redirect and association in one transaction and writes `publisher.document-deleted`. It needs `delete` and the newest `expectedVersion`. A policy hold, or anything but a definite "not held" from the policy port, refuses (`held`). Links to it then render as text. **[T]** Optional `acknowledgedLinks`, `impactRevision` and `purpose` bind the caller's review of the impact; when supplied they must match (`still-linked`, `version-stale`). Consumers should always show backlinks and send them.

## 8. Rich text

Formatted fields use the `rich-text` library's one format.

| Profile | Allows |
|---|---|
| `inline` | One paragraph: bold, italic, links, line breaks |
| `block` | Inline, plus headings, lists, quotes |
| `document` | Everything, including strikethrough, code, tables, rules, `asset:` images, `doc:` links |

Every formatted field is checked on create, save, restore and import: `not-in-profile`, `more-than-one-paragraph`, `unsafe-characters`, `image-without-alt`, `image-not-asset`, `images-unavailable` (no asset port). Raw HTML is its own text. Only `https:`, `mailto:`, `doc:`, `asset:` and site-relative links survive. Answers carry safe trees (`{ path, profile, nodes }`), never HTML.

## 9. Approval

For types with `lifecycle.approval`:

1. `submit` calls `approval.request` once for the newest revision and its digest.
2. `publish`, and scheduled execution, call `approval.decision` and proceed only on `approved` for that exact digest; otherwise `approval-missing` (or `approval-expired` **[T]**). Publishing before submitting is `review-required`.
3. A changed revision needs a new submission. Rejection, expiry or revocation leaves the document unapproved and its public revision untouched.

Who approves, how many, and that nobody approves their own request are Workflow's rules. Publisher records the association, never the authority.

```ts
type PublisherApprovalState = 'pending' | 'approved' | 'rejected' | 'expired'
interface PublisherApproval {
  request(input: { siteId: SiteId; documentId: PublisherId; type: TypeKey; version: number
    digest: Digest; permission: string; requesterId: PublisherId; correlationId: CorrelationId
    locale?: Locale }): Promise<{ approvalId: string }>
  decision(input: { approvalId: string }): Promise<{ state: PublisherApprovalState; digest: Digest
    validUntil?: Instant; policyRevision?: string }>                     // [T] optional members
}
```

## 10. Publication, scheduling and safety

- Publication needs, at the moment of effect: authority, a valid current revision, the approval (§9), recorded consent for personal-data types (`consent-missing`), a free address (`address-taken`), and **[T]** every declared constraint, every declared gate `permitted`, no applicable restriction, eligible asset references and any required audit custody. Unknown or stale mandatory evidence refuses (`policy-denied`, `safety-refused`, `provider-unavailable`, `audit-unavailable`).
- `publishAt` in the future gives `scheduled`; `unpublishAt` must follow both now and `publishAt`; a type without `scheduling` answers `scheduling-disabled`. A schedule is intent, not visibility.
- At most one pending publication and one pending expiry exist per document variant.
- Maintenance publishes and archives no earlier than due, claims each intent once, orders by due time then id, never backdates, and resumes missed work. It rechecks the approval digest, and **[T]** the requester's standing and every condition above; a failing item stays scheduled as `held`. **[T]** Read eligibility enforces `unpublishAt` even before maintenance runs; unverified time withholds time-limited content.
- **[T]** Transient failures retry after 1, 2, 4, 8 and 15 minutes, then wait for manual reconciliation. A known refusal is never retried; an uncertain commit is looked up before any retry.
- A restriction or withdrawal takes precedence over approval and schedule and is never delayed by an optional provider. A preservation hold prevents deletion and never forces visibility.

## 11. Addresses and links

- `path` is `{base}/{slug}` or `{base}/{YYYY}/{MM}/{DD}/{slug}`. A slug is up to 8 `/`-separated segments of `[a-z0-9]` words joined by `-`, at most 200 characters; the empty slug is the base. A trailing `/` redirects to the address without it.
- Paths are unique per site among published documents, across types and locales. Drafts may share; publication claims.
- Publishing a changed path records a redirect to the document (never a chain). A published document at a path wins over a redirect. A redirect answers only while its target is publicly eligible, and is site-local.
- **[T]** A former path stays reserved until `release-address`.
- `doc:` links are stored by id from the newest and published revisions. `unpublish` and `archive` take the number of linking documents the caller was shown; fewer than now is `still-linked`. **[T]** The impact answer also carries an opaque `impactRevision`, refused if changed.

```ts
type PublisherResolution =
  | { kind: 'document'; rendered: PublisherRendered }
  | { kind: 'redirect'; to: SitePath; status: 301 }
  | { kind: 'none' }
interface PublisherRendered {
  document: PublisherDocument
  links: { documents: Record<PublisherId, SitePath | null>
    assets: Record<string, { url: string; width?: number; height?: number } | null> }
  richText: { path: string; profile: 'inline' | 'block' | 'document'; nodes: RichTextNode[] }[]
  head: { title: string; description: string | null; canonicalPath: SitePath | null
    locale: Locale; publishedAt: Instant | null; modifiedAt: Instant }
  preview: boolean
  structured?: Workbook & { results: CellResult[] } | Whiteboard          // [T] §14
  byline?: { identityId: PublisherId; name: string }[]                    // [T] permitted names only
}
interface PublisherBacklink { documentId: PublisherId; type: TypeKey; status: PublisherStatus; title: string | null }
interface PublisherAddresses { current: SitePath | null; former: SitePath[] }
```

## 12. Reading and discovery

- Only published, currently eligible revisions are public. A preview of the newest revision needs `view-draft`. Missing, draft, withdrawn, erased, other-site, unauthorised and restricted-to-others are **the same answer**: `null`, `{ kind: 'none' }`, `not-found`.
- A personal-data type's subject and consent fields, and **[T]** administrative fields, never reach a reader.
- **Listings:** equality filters on `filterable` fields (an array matches when it contains the value), up to 100, default 20 (new paged operations default 25), offset ≤10,000. **[T]** Also `ownerGroupId`, title `search` (≤160), and an opaque `cursor` bound to scope, query and sort with an id tie-break; each page is authorised again and counts never reveal hidden records.
- **Feeds:** RSS 2.0 or Atom 1.0 of a listable public type's newest published documents (≤100), text escaped, addresses absolute from an `https:` or `http:` origin with no path or credentials; an unaddressed entry is `urn:uuid:<id>` without a link.
- **Sitemap:** `{ path, lastModified, type }` for each published public document with an address; **[T]** paged, 1,000 entries per page.
- **[T] Restricted types:** no path, feed, sitemap entry, public preview or public discovery. Published reads need a caller with current `publisher.<type>.read` for the exact tenant and owner group; membership or hierarchy alone confers nothing. Responses are `no-store`.
- **[T] Current item:** for a type with an exclusive period, the one document whose period covers the clock's now, or `null`; unverified time answers `null`.
- **[T] Visibility revalidation:** a consumer holding a reference asks again before each disclosure: `{ eligible: true, documentId, locale, version, digest, observedAt, validUntil }` or concealed absence. No cached authority.

```ts
interface PublisherListingQuery {
  siteId: SiteId; type: TypeKey; locale?: Locale; filters?: Record<string, string>
  order?: PublisherOrder; limit?: number; offset?: number
  viewer?: PublisherSubject | null; ownerGroupId?: string; search?: string; cursor?: string // [T]
}
interface PublisherListing { documents: PublisherDocument[]; total: number; nextCursor?: string /* [T] */ }
interface PublisherSitemapEntry { path: SitePath; lastModified: Instant; type: TypeKey }
```

## 13. Collaborative authoring **[T]**

One working session per scope, document, locale and base revision; a checkpoint is a recoverable draft and only `commitSession` creates a revision. The types, guarantees and limits are defined once, in §37 *Collaborative authoring*.

## 14. Workbooks and whiteboards **[T]**

Types with `content: 'workbook'` or `'whiteboard'` hold a bounded, versioned structure under the ordinary envelope and lifecycle. `Workbook`, `Whiteboard`, their calculation rules, bounds and exchange formats are defined once, in §37 *Workbooks and whiteboards*.

## 15. Personal data, restrictions and retention

- Personal-data types: publishing needs `consentField` (`{ givenAt: Instant; statement: string }`). `exportPublisherPersonData` answers every revision of every such document naming the person, on every site; `erasePublisherPerson` deletes exactly those with their links and redirects, writes `document-unpublished` (`erased`) and `person-erased`, and is safe to repeat. Superseded revisions expire after `retentionDays` (30–2,190).
- **[T]** Both are qualified by a verified Privacy request (§23) and answer per document: `erased`, `redacted`, `withheld`, `held`, `pending` or `unknown`. A hold preserves restricted evidence and never exposure. Erasure may invalidate a digest and its approval; no shadow copy is kept. No promise is made about copies held by others.
- **[T]** Restrictions: `recordRestriction({ documentId, locale?, version?, assetId?, kind: 'visibility' | 'preservation' | 'erasure' | 'consent' | 'rights' | 'safety', effect: 'apply' | 'release', ownerRef, policyRevision, effectiveFrom, effectiveUntil?, requestId })` from the owning authority only; Publisher enforces it and authors no policy. Enforcement precedes cache and projection invalidation, which follow from events.

## 16. Contributions **[T]**

Off unless a type declares `contribution`, and Authorisation, Media and Workflow are composed; otherwise `contribution-disabled`.

```ts
interface ContributionIntent { requestId: RequestId; locale: Locale; assetId: string; assetRevision: string
  caption?: string; alt: string; rightsRef: string; consentRef?: string }
type ContributionStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'failed'
interface ContributionReceipt { receiptId: PublisherId; documentId: PublisherId; locale: Locale
  status: ContributionStatus; receiptVersion: number; digest: Digest; caseRef?: string
  includedVersion?: number; createdAt: Instant; updatedAt: Instant }
```

Submission needs `contribute` and membership of the document's owner group. Per submitter and tenant, one `requestId` means one intent (`request-mismatch` otherwise) and one Workflow case bound to the submission digest. Rejection, expiry, withdrawal and cancellation close the receipt. Inclusion needs `include`, rechecks the case, the submitter's standing, asset eligibility, constraints and `expectedVersion`, then atomically creates a draft revision and marks the receipt `accepted`. A version conflict leaves it `pending`; a changed asset, caption or policy needs a new submission. All statuses but `pending` are final. A result nobody can confirm is reported unknown, never as success. Submitters see only their own receipts.

## 17. Import, export and source candidates

`PublisherBundle`: `{ format: 'nuxt-layers.publisher'; version: 1; exportedAt; types; documents }`, each document with its envelope, every revision's content and its redirects. Import (also how a host seeds content) is into documents that do not exist, checks every revision as a save would, is all or nothing, and writes `publisher.content-imported`.

```ts
interface PublisherBundle { format: 'nuxt-layers.publisher'; version: 1; exportedAt: Instant; types: TypeKey[]
  documents: PublisherBundleDocument[] }
interface PublisherBundleDocument { id: PublisherId; type: TypeKey; status: PublisherStatus
  publishedVersion: number | null; reviewVersion: number | null; publishAt: Instant | null; unpublishAt: Instant | null
  createdAt: Instant; updatedAt: Instant; publishedAt: Instant | null
  versions: { version: number; savedAt: Instant; savedBy: PublisherId | null; restoredFrom: number | null
    content: PublisherContent }[]                  // at least one
  redirects: SitePath[] }
interface PublisherPersonExport { format: 'nuxt-layers.publisher.person'; version: 1; identityId: PublisherId
  exportedAt: Instant; documents: (PublisherBundleDocument & { siteId: SiteId })[] }
```

**[T]** Inspect first (`inspectContentImport` → digest, problems, collisions, losses), then commit that digest (`import-changed` otherwise) as **drafts with new ids**: internal references are remapped, destination references reauthorised, and no foreign approval, consent, address or publication state is trusted. Commit is atomic per document and reports each as committed, refused or unknown. Over HTTP, batches are ≤100 items and 20 MiB; larger exports are jobs (≤100 MiB) with an expiring result. The existing server function `importPublisherContent` keeps its trusted seeding behaviour.

`acceptSourceCandidate` **[T]** takes `{ sourceOwner, sourceRef, sourceRevision, sourceDigest, rights, locale, type, content, documentId?, expectedVersion?, requestId }` from a delegated source. The same source revision and locale is idempotent; a changed one makes a new draft, never a public change.

## 18. Server functions

The editorial client and its server functions are defined in §37; where §37 names an operation, its signature governs for that facet.

Server code only, auto-imported. `Acting = { siteId: SiteId; subject: PublisherSubject; correlationId: CorrelationId }`. A failure throws `PublisherFailure { code, reason? }`. Every answer is parsed with the contract's schemas. **[T]** Every function accepts an optional `signal: AbortSignal`, and every command an optional `requestId`; new commands require it.

Implemented:

```ts
createPublisherDocument(i: Acting & { type: TypeKey; content: PublisherContentInput
  /* [T]: */ ownerGroupId?: string; provenance?: PublisherProvenance }): Promise<PublisherDocument>
transitionPublisherDocument(i: Acting & { documentId; request: PublisherActionRequestInput }): Promise<PublisherDocument>
deletePublisherDocument(i: Acting & { documentId; expectedVersion: number }): Promise<{ versions: number }>
getPublisherDocument(i: { siteId; subject; documentId; version?: number; locale?: Locale /* [T] */ }): Promise<PublisherDocument>
listPublisherDocuments(i: { siteId; subject; type; search?: string; status?: PublisherStatus; limit?: number; offset?: number
  locale?; ownerGroupId?; from?: Instant; to?: Instant; issue?: boolean; cursor? /* [T] */ }): Promise<PublisherListing>
listPublisherHistory(i: { siteId; subject; documentId; locale? /* [T] */ }): Promise<PublisherVersion[]>
listPublisherBacklinks(i: { siteId; subject; documentId }): Promise<PublisherBacklink[]>
resolvePublisherPath(i: { siteId; path: string; viewer?: PublisherSubject | null; preview?: boolean; locale?: Locale /* [T] */ }): Promise<PublisherResolution>
getPublishedDocument(i: ({ path: string } | { documentId: PublisherId }) & { siteId; viewer?; preview?; locale? }): Promise<PublisherRendered | null>
listPublishedDocuments(q: PublisherListingQuery): Promise<PublisherListing>
getPublisherFeed(i: { siteId; type; format: 'rss' | 'atom'; origin: string; limit?: number; locale? /* [T] */ }): Promise<string>
listPublisherSitemapEntries(i: { siteId }): Promise<PublisherSitemapEntry[]>
getPublisherAddresses(i: { siteId; documentId; locale? /* [T] */ }): Promise<PublisherAddresses>
runPublisherMaintenance(): Promise<{ published: number; unpublished: number; versionsDeleted: number }>
relayPublisherOutbox(i?: { limit?: number }): Promise<number>
exportPublisherContent(i: { siteId; types?: readonly TypeKey[] }): Promise<PublisherBundle>
importPublisherContent(i: { siteId; bundle: unknown; correlationId }): Promise<{ documents: number; versions: number }>
exportPublisherPersonData(i: { identityId }): Promise<PublisherPersonExport>
erasePublisherPerson(i: { identityId; correlationId }): Promise<{ documents: number; versions: number }>
```

Target **[T]** (`Command = Acting & { requestId: RequestId }`; `Page<T> = { items: T[]; nextCursor?: string; observedAt: Instant }`):

| Function | Input beyond `Acting` or `Command` → result |
|---|---|
| `listPublisherDocumentTypes`, `getPublisherDocumentType` | `type?` → `PublisherTypeView[]` or `PublisherTypeView` |
| `getPublisherPreview` | `documentId, version?, locale?` → `PublisherRendered` (`preview: true`; needs `view-draft`) |
| `listPublisherHistoryPage` | `documentId, cursor?, limit?` → `Page<PublisherVersion>` |
| `getPublisherImpact` | `documentId, locale?` → `{ impactRevision; count; backlinks: PublisherBacklink[] }` |
| `evaluatePublicationEligibility` | `documentId, locale?, version, digest, action, at?` → `{ outcome: 'permitted' \| 'held' \| 'refused' \| 'pending' \| 'unknown'; reasons: string[]; evidence: { owner; ref; observedAt; validUntil }[] }` (no change) |
| `recordRestriction` | §15 → `PublisherReceipt` |
| `getCurrentPublishedDocument` | `{ siteId; ownerGroupId; type; locale?; viewer? }` → `PublisherRendered \| null` |
| `revalidatePublisherVisibility` | `{ siteId; documentId; version?; locale?; viewer?; purpose }` → §12 result or `null` |
| `listPublishedSitemapPage` | `{ siteId; locale?; cursor? }` → `Page<PublisherSitemapEntry>` |
| `acceptSourceCandidate` | §17 → `PublisherReceipt` |
| `submitContribution`, `getContribution`, `listContributions`, `cancelContribution`, `includeContribution` | §16: `documentId + intent`; `receiptId` or `requestId`; `documentId, status?, cursor?`; `receiptId, receiptVersion`; `receiptId, receiptVersion, expectedVersion` → `ContributionReceipt` or page |
| `joinPublisherSession` | `documentId, locale?, mode, formatVersion: 1, epoch?, afterWatermark?` → `SessionSnapshot` |
| `subscribePublisherSession` | `documentId, sessionId, epoch, afterWatermark` → `AsyncIterable<StreamEvent>` |
| `applyPublisherUpdate` | `documentId, sessionId, Update` → `PublisherReceipt` (with `watermark`) |
| `updatePublisherPresence`, `leavePublisherSession` | `documentId, sessionId, epoch, cursor?` → `Participant`; leave → `PublisherReceipt` |
| `checkpointPublisherSession`, `commitPublisherSession` | `documentId, sessionId, epoch, expectedVersion, watermark` (commit also `checkpointId`) → `Checkpoint`; `PublisherReceipt` |
| `resolveSessionConflict` | `documentId, sessionId, epoch, watermark, expectedVersion, candidate: PublisherContentInput` → `SessionSnapshot` |
| `getPublisherReceipt` | `documentId, requestId` → `PublisherReceipt \| null` |
| `inspectContentImport`, `commitContentImport` | `bundle`, and `digest` to commit → `ImportReport` |
| `exportPublisherSelection` | `{ documents: { documentId; version?; locale? }[] }` or `{ types }` → `PublisherBundle` or `{ workId }` |
| `inspectStructuredImport`, `commitStructuredImport` | `type, format: 'json' \| 'csv' \| 'tsv', bytes, mapping?`, and `digest`, `approvedLosses` to commit → `ImportReport`; `PublisherReceipt` |
| `exportStructuredDocument` | `documentId, version, format, sheetId?, options?, approvedLosses?` → `{ bytes; mediaType; digest?; sourceVersion; losses: string[] }` |
| `listPublisherWork`, `controlPublisherWork` | `status?, due?, cursor?` → `Page<PublisherWork>`; `workId, action: 'retry' \| 'cancel' \| 'reconcile', expectedState` → `PublisherWork` |
| `recordDeliveryEvidence` | Integrations only: `documentId, version, destination, attemptRef, status` → `PublisherReceipt` |
| `queryPublisherReport`, `exportPublisherReport` | `measure, from, to, groupBy, filters?, cursor?`, `format: 'csv' \| 'json'` (CSV spreadsheet-safe) → `PublisherReport` |

```ts
interface PublisherReceipt { requestId: RequestId; operation: string
  outcome: 'committed' | 'rejected' | 'failed' | 'cancelled' | 'pending' | 'uncertain'
  documentId?: PublisherId; locale?: Locale; version?: number; digest?: Digest; watermark?: number
  workId?: PublisherId; reason?: string; recordedAt: Instant; correlationId: CorrelationId }
interface ImportReport { digest: Digest; problems: { item: string; code: string }[]; collisions: string[]
  losses: string[]; items?: { item: string; outcome: 'committed' | 'refused' | 'unknown'; documentId?: PublisherId }[] }
interface PublisherWork { id: PublisherId; kind: 'publish' | 'expire' | 'retention' | 'checkpoint-cleanup' | 'export' | 'delivery' | 'relay'
  documentId?: PublisherId; state: 'pending' | 'due' | 'held' | 'executing' | 'completed' | 'cancelled' | 'failed' | 'uncertain'
  dueAt?: Instant; attempts: number; nextAttemptAt?: Instant; reason?: string; updatedAt: Instant }
interface PublisherReport { definitionVersion: 1; from: Instant; to: Instant; observedAt: Instant
  watermark: string; complete: boolean; exclusions: string[]
  measure: 'documents' | 'decision-time' | 'publication-time' | 'schedules' | 'withdrawals'
    | 'retention' | 'delivery' | 'collaboration-conflicts' | 'event-lag'
  rows: { group: Record<string, string>; documents: number; variants: number; count?: number; seconds?: number }[]
  nextCursor?: string }
```

Reports count distinct documents and variants and elapsed times over half-open UTC periods, grouped by type, site, locale, status, exposure, hold or outcome, and suppress what the caller may not see.

## 19. HTTP API

Under `/api/publisher`, optional: `runtimeConfig.publisher.api.enabled: false` (or `NUXT_PUBLISHER_API_ENABLED=false`) makes every route a plain 404 before any port is asked; server functions still work. Routes call the same functions, with identical checks. JSON bodies and queries are strict. State changes need an `Origin` (or `Referer`) on the request's host. `x-correlation-id` is used when a valid UUID, else generated. Preview answers are `Cache-Control: private, no-store` and `GET /resolve` without preview is `public, max-age=60`. **[T]** Every other privileged answer is `no-store`, and previews carry `noindex`. Bodies are the function input without `siteId`, `subject`, `correlationId` and path ids.

| Method and path | Who | Function |
|---|---|---|
| `GET /resolve?path=&preview=1` | Anyone; preview `view-draft` | `resolvePublisherPath` |
| `GET /documents?type=&…` (other parameters are filters) | Anyone, or `read` | `listPublishedDocuments` |
| `GET /feeds/{type}/rss`, `/atom` | Anyone | `getPublisherFeed` |
| `GET /admin/types` | Signed in | Types the caller may touch |
| `GET`, `POST /admin/documents` (201) | `view-draft`, `edit` | list, create |
| `GET`, `DELETE /admin/documents/{id}` | `view-draft`, `delete` | get, delete (`{ expectedVersion }`) |
| `POST /admin/documents/{id}/actions` | per action | transition |
| `GET /admin/documents/{id}/history`, `/backlinks`, `/preview` | `view-draft` | history, backlinks, preview |

Editorial projections of these routes are selected by `X-Publisher-Contract: editorial-2` (§37).

Target **[T]**:

| Method and path | Function |
|---|---|
| `GET /documents/{id}`, `/documents/{id}/addresses`, `/documents/{id}/visibility`, `GET /sitemap` | published read, addresses, revalidation, sitemap page |
| `POST /documents/{id}/contributions`; `GET /contributions/{receiptId}`, `GET /contributions?requestId=`; `POST /contributions/{receiptId}/cancel` | submit, get, cancel |
| `GET /admin/documents/{id}/contributions`; `POST /admin/contributions/{receiptId}/include` | list, include |
| `GET /admin/types/{type}`; `POST /admin/documents/candidates` (201) | type; candidate |
| `POST /admin/documents/{id}/eligibility`, `/restrictions` | eligibility, restriction |
| `POST /admin/documents/{id}/sessions`; `GET …/sessions/{sessionId}/stream`; `POST …/updates`, `/presence`, `/checkpoints`, `/commits`, `/rebase`; `DELETE …/participants/self` | §13 |
| `GET /admin/documents/{id}/receipts/{requestId}`; `GET …/export` | receipt; structured export |
| `POST /admin/imports/inspect`, `/admin/imports`, `/admin/exports`; `POST /admin/structured-documents/imports/inspect`, `/commit` | §17, §14 |
| `GET /admin/work`; `POST /admin/work/{id}/actions`; `GET /admin/reports`; `POST /admin/reports/exports` | work, reports |

Export of person data, erasure, maintenance, the relay and delivery evidence are never endpoints. The stream is Server-Sent Events: `event:` is the kind, `data:` the `StreamEvent` JSON, `id:` the watermark; same origin, authenticated, no token in the URL. Status: 200, 201, 202 (durable pending work), 204, 301, then §20.

### 19.1 Typed client

`usePublisher()` calls the API and decides nothing: `resolve(path, preview)`, `list(query)`, `types()`, `documents(query)`, `document(id, version?)`, `history(id)`, `backlinks(id)`, `create(type, content)`, `act(id, action)`, `remove(id, expectedVersion)`. **[T]** It gains one method per new route, named as the server function without `Publisher`. `publisherErrorOf(error)` answers `{ code, reason? } | null`.

```ts
interface PublisherTypeView {
  type: TypeKey; label: { one: string; many: string }; address: PublisherTypeDeclaration['address']
  listing: { listable: boolean; order: string; filterable: string[] }
  lifecycle: { approval: boolean; scheduling: boolean }; personalData: boolean
  richTextFields: { path: string; profile: string; max: number }[]; schema: object /* JSON Schema */
  may: Record<PublisherPermissionAction, boolean>
  audience?: 'public' | 'restricted'; content?: 'fields' | 'workbook' | 'whiteboard'; definitionVersion?: number // [T]
}
```

## 20. Errors

Server functions throw `PublisherFailure`; HTTP answers `{ code, messageKey, reason? }`. No answer carries a value, stack, private identifier or provider text. `forbidden` never says whether a document exists. Treat an unknown code as `unavailable` and an unknown reason as its code.

| Code | HTTP | Retry | Reasons |
|---|---|---|---|
| `unauthenticated` | 401 | No | — |
| `forbidden`, `insufficient-assurance` | 403 | No; step up for the latter | `step-up` |
| `not-found` | 404 | No | — |
| `validation-failed` | 400 | No; correct the input | `unknown-type`, `not-a-slug`, `address-required`, `address-not-allowed`, `date-required`, `not-in-profile`, `more-than-one-paragraph`, `image-without-alt`, `image-not-asset`, `images-unavailable`, `unknown-filter`, a field schema's code; **[T]** `invalid-update`, `unsupported-format`, `invalid-locale`, `invalid-address`, `invalid-time`, `invalid-reference`, `invalid-provenance`, `import-invalid`, `limit-invalid` |
| `conflict` | 409 | No; reload and reconcile | `version-stale`, `invalid-transition`, `address-taken`, `review-required`, `approval-missing`, `consent-missing`, `scheduling-disabled`, `still-linked`, `held`, `erased`; **[T]** `approval-expired`, `source-stale`, `policy-denied`, `safety-refused`, `import-changed`, `retention-required`, `period-occupied`, `contribution-disabled`, `session-expired`, `session-stale`, `update-conflict`, `checkpoint-stale`, `request-mismatch` |
| `throttled` **[T]** | 429 | When the window passes, same `requestId` | `limit-exceeded` |
| `unavailable` | 503 | After restoring the prerequisite; look up the receipt first if a command was sent | **[T]** `provider-unavailable`, `clock-unavailable`, `audit-unavailable`, `outcome-unknown`, `timeout`, `integrity-failed`, `internal` |

**[T]** `PUBLISHER_ERROR_CATALOGUE` is an Error Normalisation catalogue (`schemaVersion: 1`, `source: 'publisher'`) with one definition per reason: `inputCode` the reason, `code` and `messageKey` `publisher.<reason>` and `publisher.error.<reason>`, categories `invalid`, `unauthenticated`, `forbidden`, `not_found`, `conflict`, `throttled`, `unavailable` or `internal` (`integrity-failed`, `internal`), and `retry` `no`, `conditional` or `unknown` (`outcome-unknown`, `timeout`, `integrity-failed`, `internal`).

## 21. Permissions

`publisherPermissions(registry)` answers `{ permission, type, action }[]` for the host to register with Authorisation, which owns risk, assurance, grants and roles. Where Authorisation's name grammar differs, the host registers a one-to-one mapping.

| `publisher.<type>.` | Allows |
|---|---|
| `view-draft` | Drafts, history, backlinks, administration lists, previews, authorised export |
| `edit` | Create, save, submit, withdraw, reopen, restore; **[T]** collaborate, import, candidates |
| `publish` | Publish, schedule, unpublish, archive; **[T]** cancel, addresses, eligibility |
| `delete` | Delete |
| `operate` **[T]** | Work reconciliation; never replaces the underlying action's permission |
| `report` **[T]** | Reports, within what may be seen |
| `read` **[T]** | Restricted types only: published reads |
| `contribute`, `contribution-own`, `include` **[T]** | Contribution types only: submit; read and cancel own; list and include |

None implies another. **[T]** Service permissions, granted only for their purpose: `publisher.source.accept`, `publisher.restriction.apply`, `publisher.rights.execute`, `publisher.delivery.record`, `publisher.work.execute`.

```ts
interface PublisherAccessDecision {
  decide(subject: PublisherSubject, action: string, resource: {
    siteId: SiteId; type: TypeKey; documentId: PublisherId | null
    tenantId?: string; ownerGroupId?: string; locale?: Locale           // [T]
  }): Promise<{ allowed: boolean; reason?: string }>
}
```

`reason: 'step-up'` answers `insufficient-assurance`; any other refusal `forbidden`; a throw or malformed answer `unavailable`. Authority is checked at every operation, scheduled execution, stream event and receipt read.

## 22. Events

Written to the outbox in the same transaction as the change; relayed at least once through `publish`. Identifiers, codes, counts and times only: never content, a path, a name or a presence.

```ts
type PublisherEvent = { eventId: PublisherId; type: `publisher.${string}`; occurredAt: Instant
  correlationId: CorrelationId; actorId: PublisherId | null; data: object
  // [T] always emitted by the target, optional in the schema for stored events
  source?: 'publisher'; schemaVersion?: 1; sequence?: number; causationId?: PublisherId }
```

Every `data` about a document carries `siteId`, `documentId`, `type` (**[T]** and `locale` where it concerns a variant).

| `publisher.` + type | Further data |
|---|---|
| `document-created` | `version` |
| `document-saved` | `version`, `restoredFrom` |
| `review-requested` | `version`, `approvalId` |
| `review-withdrawn`, `document-reopened` | — |
| `document-scheduled` | `version`, `publishAt`, `unpublishAt` |
| `document-published` | `version`, `unpublishAt` |
| `document-unpublished` | `reasonCode`: `unpublished`, `archived`, `expired`, `erased` |
| `address-changed` | `redirectRecorded` |
| `document-deleted` | `versions` |
| `person-erased` | `identityId`, `documents`, `versions` (no document fields) |
| `content-imported` | `siteId`, `documents`, `versions` |
| `retention-applied` | `versions` |
| **[T]** `review-resolved` | `version`, `outcome` |
| **[T]** `document-archived` (in addition to `document-unpublished`) | — |
| **[T]** `schedule-cancelled`, `schedule-held` | `version`, `reasonCode` |
| **[T]** `restriction-applied`, `restriction-released` | `kind` |
| **[T]** `locale-candidate-accepted`, `collaboration-committed` | `version` |
| **[T]** `delivery-evidence-recorded` | `version`, `status` |
| **[T]** `contribution-received`, `contribution-resolved` | `receiptId`, `status` |

**[T]** Events about a committed revision also carry its `digest`. Publisher takes changes to approval, asset eligibility, moderation, privacy or legal standing, translations, site binding and delivery only as hints: it confirms them through the owning port before acting, deduplicates them and tolerates delay and reordering.

Consumers deduplicate by `eventId`, order by `sequence` per document and locale (no global order), detect gaps and re-read the source. A failed relay keeps the event; the cursor advances only when `publish` resolves.

## 23. Ports: contracts Publisher consumes

A port rejects on failure; Publisher then answers `unavailable` for the affected operation, never a partial or assumed result. Adapters from a provider's public contract are supplied by the provider or the host's one composition call; neither side imports the other's internals.

| Port | Provider (owner of the information) | Required when | If absent or failing |
|---|---|---|---|
| `pool` | Host, scoped PostgreSQL | Always | Composition fails; operations `unavailable` |
| `types` | Host or kit | Always | Composition fails |
| `resolveCaller` | Authentication | Always | Protected operations refused |
| `decide` | Authorisation | Always | Refused |
| `resolveSite` | Site Hosting or host | HTTP API | Readers `not-found`, administration `forbidden` |
| `now` | Clock: pass `() => clock.now()` | Always (system clock if omitted, unqualified) | `unavailable` |
| `approval` | Workflow | Approval types | Composition fails; publication refused |
| `policy` | Policy or host | Holds in use | Without: nothing held. Failing: delete refused |
| `assets` | Media's Publisher asset adapter | Images | Images refused; unresolved assets withheld |
| `titleTemplate` | Configuration or host | Never | Title alone |
| `publish` | Message Queue or host | Never | Events wait in the outbox |
| `resolveScope` **[T]** | IAM and Site Hosting through the host | Restricted types, contributions, owner groups, reports, the editorial facet | Composition fails for those |
| `media` **[T]** | Media | Asset references in types with constraints, contributions, boards | Unresolved required asset blocks publication; revoked asset withheld |
| `gates` **[T]** | Privacy, Legal Compliance, Content Security, Moderation, commercial entitlement | A type declares the gate | Affected exposure or deletion refused |
| `contributions` **[T]** | Workflow | A type declares `contribution` | Contribution refused |
| `audit` **[T]** | Audit | Risk-selected operations | Those operations refused |
| `configuration` **[T]** | Configuration | Governed overrides | Declared defaults; required values unresolved refuse |
| `diagnostics` **[T]** | Logging | Never | Degradation reported; source outcome kept |
| `bylines` **[T]** | Profile | Never | Byline withheld |
| `vocabulary` **[T]** | Metadata | A type references terms | Optional terms withheld; required refused |
| `fileGenerator` **[T]** | Export | Generated file formats | Those formats unavailable |

```ts
interface PublisherPolicy { isHeld(i: { siteId; documentId; type }): Promise<boolean> }
interface PublisherAssetResolver {
  resolve(i: { siteId; assetIds: readonly string[] }):
    Promise<Readonly<Record<string, { url: string; width?: number; height?: number } | null>>>
}   // url is https: or a site path; a missing key or bad value is treated as null
interface PublisherTitleTemplate { format(i: { siteId; title; type; locale }): string | Promise<string> }

// [T]
interface PublisherMediaPort {
  check(i: { scope: PublisherScope; documentId; assets: { assetId: string; revisionId?: string }[]; audience: 'public' | 'restricted' }):
    Promise<{ assetId: string; eligible: boolean; validUntil: Instant }[]>
  reserve?(i: { scope; documentId; assetId: string; audience; operationKey: string }): Promise<{ reservationId: string }>
  confirm?(i: { reservationId: string; sourceVersion: string; operationKey: string }): Promise<void>
  release?(i: { reservationId: string; operationKey: string }): Promise<void>
}
interface PublisherGatePort {
  gate: PublisherGate
  evaluate(i: { siteId; scope?: PublisherScope; documentId; type; locale; version: number; digest: Digest
    action: 'publish' | 'expose' | 'delete' | 'export' | 'erase' }):
    Promise<{ outcome: 'permitted' | 'refused' | 'held' | 'unknown'; ref: string; policyRevision?: string
      observedAt: Instant; validUntil: Instant }>
}
interface PublisherContributionProcedure {
  request(i: { siteId; documentId; receiptId; digest: Digest; requesterId; correlationId }): Promise<{ caseRef: string }>
  outcome(i: { caseRef: string; digest: Digest }): Promise<{ state: PublisherApprovalState | 'withdrawn'; digest: Digest; validUntil?: Instant }>
  withdraw(i: { caseRef: string; correlationId }): Promise<void>
}
interface PublisherAuditPort {
  record(i: { action: `publisher.${string}`; actorId: PublisherId | null; siteId; targetId: string; version?: number
    digest?: Digest; occurredAt: Instant; correlationId; outcome: string }): Promise<'accepted' | 'refused' | 'unknown'>
}
interface PublisherConfigurationPort { effective(i: { siteId; scope?: PublisherScope; keys: string[] }): Promise<Record<string, unknown>> }
interface PublisherDiagnosticsPort { submit(fact: PublisherDiagnostic): void }   // never blocks or throws
interface PublisherBylinePort { names(i: { siteId; identityIds: PublisherId[] }): Promise<Record<PublisherId, string>> }
interface PublisherVocabularyPort { resolve(i: { siteId; termIds: string[]; locale: Locale }): Promise<Record<string, string | null>> }
interface PublisherFileGenerator {
  formats(): Promise<{ source: 'workbook' | 'whiteboard'; format: 'xlsx' | 'ods' | 'pdf' | 'svg' | 'png' | 'jpeg'; losses: string[] }[]>
  generate(i: { format: string; projection: Workbook | Whiteboard; approvedLosses: string[]; signal?: AbortSignal }):
    Promise<{ bytes: Uint8Array; mediaType: string; digest: Digest }>
}
```

Error Normalisation (catalogue format) and `rich-text` are stateless library dependencies, not ports.

## 24. Settings

| Setting (`publisher.`) | Default | Range or values | Scope |
|---|---|---|---|
| `api.enabled` | `true` | boolean | Installation or host |
| `publication.defaultLocale` **[T]** | `en-GB` | BCP 47 | Installation, tenant, site |
| `publication.defaultVisibility` **[T]** | `private` | `private`, `public`; never publishes or overrides a type | Installation, tenant, site |
| `collaboration.autosaveIdleMs`, `.autosaveMaxMs` **[T]** | 2000, 15000 | 500–5000; 5000–15000, max > idle | Installation, tenant, site |
| `collaboration.checkpointRetentionDays` **[T]** | 7 | 1–7 (holds apply) | Installation, tenant, site |
| `collaboration.participantLimit` **[T]** | 20 | 1–20 | Installation, tenant, site |
| `limits.snapshotBytes`, `.batchItems`, `.pageSize` **[T]** | 2097152, 100, 100 | ≤ these ceilings | Installation; narrower below |
| `maintenance.intervalSeconds`, `.receiptRetentionDays` **[T]** | 60, 7 | 10–60; 7–30 | Installation |
| `retention.personalDataDays` **[T]** | none | 30–2,190 | Qualified per type and scope |

**[T]** A change that affects eligibility or disclosure invalidates projections and re-evaluates pending work before it takes effect.

Composition options fix `schema` and `settings`; a type's `retentionDays` fixes its retention unless a stricter lawful requirement applies. Precedence: a stricter installation limit or mandatory policy, then site, tenant, installation, host `settings`, default. Invalid or required-but-unresolved values refuse. The only environment variable read is `NUXT_PUBLISHER_API_ENABLED`. There are no Publisher secrets.

## 25. Consistency, concurrency and recovery

- A source change, pointers, address, receipt and event commit in one transaction, or not at all. No success is reported on failed persistence.
- `expectedVersion` refuses lost updates; address and period uniqueness are decided atomically; concurrent scheduled and manual effects happen once.
- **[T]** One `requestId` per scope, actor and operation: the same intent returns the same receipt, another is `request-mismatch`; kept at least 7 days, after which a lookup is unknown, never assumed rolled back. Without `requestId`, after a lost answer re-read before repeating.
- Command deadline 30 s **[T]**. Cancellation before commit refuses; after it the work stands and is found by receipt. No claim of atomicity across other owners: their effects are pending, failed or unknown until reconciled.
- Recovery: restore in isolation, verify scope, digests, revision, address, link and outbox integrity, reapply erasures and restrictions, then resume disclosure. No acknowledged commit is lost on an ordinary restart. Unverified scopes are refused.
- **[T]** Recovery of 10,000 documents and 100,000 revisions reconciles within 30 minutes of a usable database. Quotas isolate tenant, site and session and keep capacity for withdrawal and safety actions. With no message delivery, new non-safety work is throttled before the outbox exhausts capacity; no event is discarded.
- Shutdown **[T]**: stop accepting, release claims, flush eligible checkpoints within the deadline or report the last durable watermark, keep the outbox.

## 26. Scheduled work

`tasks`: `publisher-maintenance` every `1m` (schedules, expiry, retention, **[T]** checkpoint and receipt cleanup, reconciliation) and `publisher-relay` every `1m` when `publish` is given. Both idempotent, claim before acting, tolerate overlap and missed runs, and are never endpoints. The host's scheduler runs them; with none, timed publication does not happen and the deployment must report it.

## 27. Security, privacy and storage

- **[T]** Draft, preview and protected responses are `no-store`, `no-referrer`, frame-protected and `noindex`.
- Server-side enforcement only; a permission-aware screen is not protection. Tenant and site isolation covers every read, write, stream, event, report, cache, error and log.
- Strict bounded input; no arbitrary HTML, executable content, macros or remote fetching of supplied URLs; parameterised SQL; CSRF and origin checks; quotas per tenant, site and session. Baseline ASVS 5 Level 2, with Level 3 where risk selects it.
- Scoped migration and runtime database roles; host-managed encryption, backups and credentials.
- No cookies, browser storage or shared cache of protected data. Public projections, if cached **[T]**, are keyed by scope, locale, revision and policy, live at most 60 s, and eligibility is rechecked before every disclosure.
- Storage is Publisher's own schema only; see [STORAGE-REGISTER.md](STORAGE-REGISTER.md). Lawful basis, notices and retention decisions are the host's and Privacy's.

## 28. Observability **[T]** (beyond server error logging)

- Diagnostics (`PublisherDiagnostic = { source: 'publisher'; code: string; severity: 'info' | 'warning' | 'error' | 'critical'; operation: string; at: Instant; correlationId; scope?: string; resourceId?: string; durationMs?: number; count?: number; outcome: string }`), codes `composition-invalid`, `provider-unavailable`, `validation-refused`, `authority-refused`, `version-conflict`, `checkpoint-failed`, `recovery-loss`, `schedule-held`, `schedule-failed`, `outbox-lag`, `relay-uncertain`, `delivery-uncertain`, `integrity-failed`, `retention-failed`, `capacity-throttled`, `reconciliation-completed`.
- Audit actions `publisher.<action>`: `document-create`, `-save`, `-submit`, `-withdraw`, `-publish`, `-unpublish`, `-archive`, `-reopen`, `-restore`, `-delete`, `schedule-create`, `-cancel`, `-execute`, `address-change`, `-release`, `restriction-apply`, `-release`, `candidate-accept`, `import`, `export`, `subject-export`, `subject-erase`, `retention-apply`, `collaboration-join`, `-revoke`, `-checkpoint`, `-commit`, `-rebase`, `work-control`, `permission-refusal`, `sensitive-read`. Never content.
- Metrics: latency, throughput, refusals and conflicts, sessions, checkpoint age, due backlog, outbox age, blocked visibility, provider health; bounded, non-identifying labels.

Capacity targets for acceptance, per installation: 10,000 documents per site, 100,000 revisions, 10 sites, 50 public readers, 10 writers, the §13 workload; p95 detail ≤300 ms, list ≤500 ms, commit ≤1 s, update and stream ≤500 ms, checkpoint ≤2 s; due work within two maintenance intervals.

## 29. Presentation, help and messages

No pages, routes, components, slots, styles or display wording. A screen the host or a kit draws must:

- take subject and site only from the server; decide nothing; send `expectedVersion` and reload on `version-stale`;
- show backlinks before unpublish, archive or delete, and pending and uncertain outcomes as such, never as success;
- answer a redirect with 301 and absence with 404;
- draw rich text from the safe tree with the answer's `links`, never as HTML; give tables and boards an accessible alternative; set title, description, canonical URL and `noindex` from `head`;
- never frame, cache or send as a Referer any administration or preview screen; meet WCAG 2.2 AA (and ATAG 2.0 for authoring), in light and dark mode and right-to-left.

Suggested views, which the host or Content Editor owns: a dashboard, a document library, an editor with history, locale and link panels, an issues list, and public paths and previews. Each shows loading, empty, unavailable, invalid, conflict, pending, uncertain and restricted states.

**[T]** Publisher contributes en-GB help topics `publisher.documents`, `.edit`, `.collaboration`, `.structured`, `.review`, `.publish`, `.locales`, `.rights`, `.import-export`, `.issues`, `.settings`, `.integration`, and message keys `publisher.error.<reason>`, `publisher.state.<state>`, `publisher.work.<state>`, `publisher.action.<action>`, `publisher.eligibility.<outcome>`, `publisher.setting.<key>`, `publisher.formula.<error>`. Parameters are typed safe values only. Messages resolve a host override, the selected locale, its approved fallback, then en-GB.

## 30. Contracts Publisher provides to other artefacts

| Consumer | Interface used | Publisher's side | State |
|---|---|---|---|
| Privacy | `PrivacyBinding.PrivacyPublicationPort` (§34) | Current publication, exact language and revision | **[T]** |
| Page Builder | Types, administration functions, `resolvePublisherPath`, `getPublishedDocument`, routes | Its four types need bounded keyed maps (§5); locale variants and list filters as above. A public read of a superseded revision is **not** provided | Functions implemented; its types **[T]** |
| Gallery | Restricted types, constraints, contributions, listings, current item, visibility | §5, §12, §16 behind Gallery's own source and contribution ports | **[T]** |
| Help | `listPublishedDocuments` and `getPublishedDocument` behind `HelpPublicationPort`; restricted articles may use a restricted type | — | Public reads implemented |
| Media | Media's `MediaReferenceSource` for owner `publisher` | **[T]** `createPublisherMediaReferenceSource()`: `present` for any asset in a current or retained revision, `absent` otherwise, `unknown` on failure | **[T]** |
| Search | Search's `SearchSourceProvider` | **[T]** `createPublisherSearchSource()`: public and permitted fields of published revisions, changes from the outbox, `disclose` by current eligibility | **[T]** |
| Localisation | Localisation's `SourceOwnerPort` | **[T]** `createPublisherLocalisationSource()`: authorise and read a revision, variant status, accept a candidate as a draft variant | **[T]** |
| Reporting | `queryPublisherReport`, `exportPublisherReport` | Source counts with coverage; no database read surface | **[T]** |
| Content Editor | `usePublisher().editorial` and its server functions (§37) | Editorial, collaboration and structured-content operations | **[T]** |
| Comments Engine | `PublisherCommentTargetBinding` (§36) | Current target eligibility and discussion opt-in | **[T]** |
| SEO, Federation, caches | Published reads, addresses, sitemap, events, revalidation | Minimised, revisioned; recheck before disclosure | Partly implemented |

The provider shapes named above are the consumer's or the other owner's published types, used structurally. No reverse runtime dependency is created: Publisher works with every one of these absent.

## 31. Consumer obligations

Supply a scoped pool, types, trusted resolvers and `decide`; run `tasks`; keep the layer's schema private; register permissions; take content only through this contract; never read tables, parse rich text as markup, cache eligibility as authority, trust a client's subject, site or digest, or imitate a missing feature. Keep `requestId` on retries, and reconcile unknown outcomes before repeating. Content from people who are not editors arrives through the host's own intake (or §16) as an ordinary draft.

## 32. Compatibility, versioning and deprecation

Compatibility version 2. While the platform is in development there are no releases; consumers follow `master`. Compatible: new optional ports, inputs, declaration members, answer fields, event data, event types, reason codes, routes and functions. Consumers must ignore unknown answer and event fields and handle unknown codes safely. Breaking (stated in the changelog, raises the version): removing or narrowing anything published, a stricter rule a consumer must act on, or changing a default. Deprecation keeps the old form for one compatible migration period. Released migrations are never edited.

Behaviour that changes compatibly when the target is implemented, and that consumers should allow for now: unchanged saves create no version; publishing re-runs the type's schema; archiving also emits `document-archived`; a `throttled` code and new reasons appear; exposure ends at `unpublishAt` without waiting for maintenance.

## 33. Test substitutes and verification

`createPublisherFakes()` (`./testing`) gives every implemented port for `composePublisher({ pool, types, ...fakes.options })` against a disposable database, with `grant`, `requireStepUp`, `held`, `approve`, `reject`, `assets`, `events`, `time`, `advance`. It throws outside tests. **[T]** It gains fakes for every new port.

A consumer may instead write an in-memory substitute of the §18 functions it uses, in test code only. It is conformant when it reproduces: strict input refusal; permissions and step-up; concealed absence and site, tenant and owner-group isolation; the state machine, `expectedVersion` and approval-by-digest; schedules on a controllable clock; address uniqueness, redirects and backlink acknowledgement; restricted reads; idempotency and unknown outcomes; dependency unavailability; event shape and at-least-once delivery. It adds no operation, relaxes no rule and is never composed in production.

Acceptance verifies, with real PostgreSQL, IAM, Clock and applicable providers: every mandatory behaviour above for each selected mode; typed and HTTP parity; API disabled and enabled; safe absence of optional providers; the 50-line composition; isolation; recovery; and compatible upgrade of stored data. Declarations, fakes and this document are not evidence of acceptance.

## 34. Privacy publication binding **[T]**

The publication-query interface exposes a scoped server projection. It resolves the exact publication reference against Publisher's current effective publication (not a draft, schedule, withdrawn, superseded or restricted one), site scope, immutable published revision, language and effective instant. The activity and purpose binding is Privacy's assertion, checked against the reference; it is not a Publisher policy or grant. It returns the original source reference and revision, language and `effectiveFrom`, with `observedAt` and `validUntil` limited by current exposure authority. No fallback to another language, revision or document: missing or unauthorised is `refused`, stale or uncertain is `unknown`. No browser route, publication effect, consent or legal qualification.

Provider-owned structural types, with no reverse dependency on Privacy. No context field is a credential: re-establish caller or workload, purpose, scope, resource, revision and expiry at the provider boundary. Expired, incomplete or contradictory results never support positive use. It is exposed by the server-only `privacy` facet of the composition (or a typed binding adapter), to authorised registered owner operations only.

```ts
export namespace PrivacyBinding {
  export type Identifier = string
  export type Instant = string
  export type Scope = { installationId: Identifier; kind: 'installation' }
    | { installationId: Identifier; kind: 'tenant'; tenantId: Identifier; ownerGroupId: Identifier }
  export type SourceRef = { owner: string; type: string; id: Identifier; scope: Scope; revision?: string }
  export type Authority = { scope: Scope; controller: SourceRef; actor: SourceRef;
    purpose: string; assurance?: SourceRef; correlationId: Identifier; deadline: Instant;
    kind: 'person'|'representative'|'guest'|'workload'|'public-intake'; proof?: SourceRef }
  export type ExternalResult<T> = { status:'verified'; value:T; source:SourceRef;
    observedAt:Instant; validUntil:Instant; revision:string } |
    { status:'refused'|'unknown'|'unavailable'; code:string }
  export type NoticeBinding = { activityRef: SourceRef; purposeId: Identifier;
    publicationRef: SourceRef; language: string; contentRevision: string; effectiveFrom: Instant }
  export interface PrivacyPublicationPort {
    current(c:Authority, binding:NoticeBinding):Promise<ExternalResult<{publication:SourceRef; language:string; contentRevision:string; effectiveFrom:Instant}>>
  }
}
```

## 35. Open reconciliation

Matters for other owners. None authorises a workaround; the affected mode stays unavailable until settled.

| With | Matter |
|---|---|
| Gallery | Its declarations give an address base without a leading `/`, `personalData` without `subjectField` and `consentField`, and no subject field for retention only; this contract requires `SitePath` and all three members. Its `requires` names `document-types`; the interface is `document-definition` |
| Page Builder | No public read of a superseded revision is offered; a pinned reference renders only while it is current |
| Help | Its port's `confirmedRevision` maps to `version`; it should bind restricted articles to a restricted type |
| Media | Reservation adapter replaces the unreserved-use adapter once implemented |
| Localisation, Search | Factories above follow their published shapes; verify on implementation |
| Export, Content Editor, SEO, Moderation, Metadata | No sufficient public contract yet: the §23 ports state what Publisher needs, for them to adapt to |
| Site Hosting | Its target `publisherSitePorts` adapter answers `resolveSite` and `resolveScope`. Installation sites have no `PublisherScope`, so features that need tenant or owner group are refused for them |
| Comments Engine | §36 needs an explicit per-type and site discussion opt-in and a composed facet to expose the binding; neither is specified yet, so `discussionAllowed` stays false |
| Content Editor | §37 documents carry a full `scope`, so composing the editorial facet needs `resolveScope` |
| Content Security | §38 names `SourceInspectionPort` and related types that its published contract does not yet define; screening stays unavailable, and publication that requires it is refused |
| Scheduler | Publisher uses the shared `{ name, every, run }` task shape; a Scheduler contribution adapter is Scheduler's or the host's |

## 36. Comments Engine source eligibility binding (target version 1) **[T]**

Compatibility 1, target server-only projection for Comments Engine. This is additive to existing public interfaces and is not implementation or acceptance evidence. It is a reusable owner-supplied binding of the named conceptual operations, not a new browser endpoint, host business adapter or reverse dependency. No private imports.
 
```ts
type Id = string
type Token = string
type Instant = string
type Scope = { installationId: Id; ownership: 'installation' } |
  { installationId: Id; ownership: 'group'; tenantId: Id; groupId: Id }
type Resolution<T> = {status:'qualified';value:T;validUntil:Instant} |
  {status:'absent'|'denied'|'unknown'}
```

UUIDs canonical RFC 9562; tokens non-empty and at most 256 UTF-8 bytes; times UTC ISO 8601. Closed version-1 objects; reject malformed, unknown fields and mismatched scope. Caller/workload, permissions, current standing and assurance come from verified server context bound at composition, never a supplied ID or token. A qualified response expires at the earliest source, policy, evidence or authority expiry. Absent/denied/unknown never grants permission; conceal inaccessible existence. Bounded requests and deadlines; unknown commitment requires lookup/reconciliation of the original operation, never new-key retry. Independent test doubles reproduce permission, scope, expiry, invalidation, failure and uncertain outcomes; no production substitute.

The approved Publisher record §3 publication-query (getPublishedDocument, revalidateVisibility) owns current publication and visibility. Comments Engine owns discussion creation, lock, contribution authority and moderation. This owner-supplied projection derives exact current target facts from the source, its explicit per-type/site discussion opt-in and live disclosure policy. Existing public/draft/preview/Privacy contracts do not change.

```ts
type TargetKey={owner:Token;type:Token;id:string}
type Subject={kind:'person'|'service';id:Id}|{kind:'anonymous'}
type Caller={subject:Subject;installationId:Id;activeScope:Scope;
 standing:'active'|'anonymous';assurance:'aal1'|'aal2'|null;
 phishingResistant:boolean;authenticatedAt?:Instant;expiresAt:Instant;assertionRef?:Token}
type Action='read'|'own.read'|'history.read'|'contribute'|'own.edit'|'own.withdraw'|
 'appreciate'|'report'|'manage'|'policy.manage'|'moderate'|'evidence.read'|
 'operation.read'|'rights.manage'|'report.read'|'operate'|'service.enforce'|
 'service.assess'|'service.source'|'service.work'|'service.discover'|'service.federate'
type TargetFacts={scope:Scope;visibilityRevision:Token;resourceRevision?:Token;
 exists:boolean;audience:'public'|'protected'|'withdrawn';eligible:boolean;discussionAllowed:boolean}
interface PublisherCommentTargetBinding {
 resolve(caller:Caller,target:TargetKey,action:Action):Promise<Resolution<TargetFacts>>
}
```

Bind a registered Publisher owner/type/site/locale source key to the immutable document/publication identity, not a path, browser-supplied tenant or draft. Verify caller assertion and current owning scope, real group or installation ownership, and source permissions for the requested purpose/action. Never return private draft or preview, unpublished, superseded, held, restricted or concealed resource existence to an ineligible caller. Public means genuinely currently public; protected requires current entitlement. Qualified `exists:true` and eligible only for actual source-visible publication; source discussionAllowed only when explicit owner opt-in remains effective. Unknown/absent/denied is not a public pointer. Only qualified allowed service sees withdrawn state for revocation, never ordinary viewer. visibilityRevision changes whenever source visibility, audience, publication, owner or opt-in changes; resourceRevision is the actual immutable published content revision. No stale authority; check before each read, admission and release, and emit scoped source invalidation on withdrawal/hold/opt-out/change. Author withdrawal exception is owned by Comments Engine, not an access grant to Publisher. Comments Engine separately decides discussion eligibility and permissions, including author-specific and moderator actions; Publisher never changes a discussion or decides comment visibility. No reverse dependency.


## 37. Editorial collaboration and structured-content facet — target compatibility 2 (additive) **[T]**

This is a scoped target publication of the approved Publisher design (entry *Publisher conceptual design* in [RESOURCES.md](RESOURCES.md)), particularly §§2.3–2.4 and 3.1–3.3. It is sufficient for Content Editor's owner-bound client and isolated substitutes. It is not an implemented or released API or a replacement for any preceding interface. Existing `usePublisher()` and server functions retain their signatures, wire formats, permissions and error meanings. The new named `editorial` member of `usePublisher()` supplies the target client below; independent server equivalents are named in the table. Consumers never write Publisher state directly. No dependency on Content Editor. Install both at accepted compatible revisions; disable managed authoring if the target facet is absent or incompatible.

### Common exported editorial types

All names in these new blocks are type exports within the additive namespace `PublisherEditorial` of the root package; blocks declare members of that same namespace. Existing symbols retain their previously published semantics. `usePublisher().editorial` is typed as `PublisherEditorial.EditorialClient`. Canonical owner IDs are lowercase UUIDv7, request IDs 1–128 printable ASCII, versions/epochs/watermarks nonnegative safe integers (revision starts at 1); opaque correlation UUID, UTC timestamps, BCP 47 locale. Inputs are closed bounded inert data; record values labelled unknown are validated against registered schema before use; never accept class instances, accessors, cycles or arbitrary executable values.

```ts
type PublisherId = string
type RequestId = string
type CorrelationId = string
type Instant = string
type Locale = string
type SiteId = string
type TypeKey = string
type Digest = string
type SitePath = string
interface PublisherScope { installationId: string; tenantId: string; ownerGroupId: string; siteId: SiteId }
interface PublisherSubject { identityId: PublisherId; readonly [key: string]: unknown }
type PublisherStatus = 'draft'|'in-review'|'scheduled'|'published'|'archived'
interface PublisherContent {
  locale: Locale; title: string; summary: string | null; fields: Record<string, unknown>
  slug: string | null; addressDate: string | null; authors: PublisherId[]
}
type PublisherContentInput = Pick<PublisherContent, 'locale'|'title'|'fields'> & Partial<PublisherContent>
interface PublisherProvenance { origin: 'authored'|'imported'|'generated'|'translated'; sourceOwner?: string;
  sourceRef?: string; sourceRevision?: string; sourceDigest?: Digest; rights?: string; licence?: string }
interface PublisherDocument extends PublisherContent {
  id: PublisherId; siteId: SiteId; scope: PublisherScope; type: TypeKey; path: SitePath | null; status: PublisherStatus
  version: number; latestVersion: number; publishedVersion: number | null; reviewVersion: number | null
  publishAt: Instant | null; unpublishAt: Instant | null; createdAt: Instant; updatedAt: Instant;
  publishedAt: Instant | null; digest: Digest; provenance?: PublisherProvenance; definitionVersion: number
  may: Partial<Record<PublisherPermissionAction, boolean>>;
  allowedActions: readonly ('save'|'submit'|'withdraw'|'publish'|'unpublish'|'archive'|'reopen'|'restore'|'remove')[]
}
type PublisherPermissionAction = 'view-draft'|'edit'|'publish'|'delete'
interface PublisherTypeView {
  type: TypeKey; label: { one: string; many: string }; address: { kind: 'none' } | { kind: 'path'; base: string; pattern: 'slug'|'date-slug' }
  listing: { listable: boolean; order: string; filterable: string[] };
  lifecycle: { approval: boolean; scheduling: boolean }; personalData: boolean;
  richTextFields: { path: string; profile: 'inline'|'block'|'document'; max: number }[];
  schema: object; may: Partial<Record<PublisherPermissionAction, boolean>>;
  definitionVersion: number; content: 'fields'|'workbook'|'whiteboard';
  widgets?: readonly { path: string; widgetId: string; version: string }[];
  defaults?: Record<string, unknown>; allowedActions: readonly ('create'|'save'|'submit'|'withdraw'|'publish'|'unpublish'|'archive'|'reopen'|'restore'|'remove')[]
}
interface PublisherVersion { documentId: PublisherId; version: number; savedAt: Instant; savedBy: PublisherId | null;
  restoredFrom: number | null; digest: Digest; locale: Locale; definitionVersion: number; redacted?: boolean }
interface PublisherBacklink { documentId: PublisherId; type: TypeKey; status: PublisherStatus; title: string | null }
interface PublisherRendered { document: PublisherDocument;
  links: { documents: Record<PublisherId, SitePath | null>; assets: Record<string, { url: string; width?: number; height?: number } | null> }
  richText: { path: string; profile: 'inline'|'block'|'document'; nodes: import('@nuxt-layers/rich-text').RichTextNode[] }[]
  head: { title: string; description: string | null; canonicalPath: SitePath | null; locale: Locale;
    publishedAt: Instant | null; modifiedAt: Instant }; preview: true
  structured?: Workbook & { results: CellResult[] } | Whiteboard;
  exportOptions?: readonly { format: StructuredFormat; available: boolean; requiredLosses: readonly string[]; reason?: string }[] }
interface LocalTime { local: string; zone: string; offset?: string }
type PublisherActionRequestInput = { expectedVersion: number; locale?: Locale; requestId: RequestId; impactRevision?: string } &
 ( { action: 'save'; content: PublisherContentInput } | { action: 'submit'|'withdraw'|'reopen' }
 | { action: 'publish'; publishAt?: Instant | null; unpublishAt?: Instant | null; publishLocal?: LocalTime; unpublishLocal?: LocalTime }
 | { action: 'unpublish'|'archive'; acknowledgedLinks: number } | { action: 'restore'; version: number } )
interface EditorialPage<T> { items: T[]; nextCursor?: string; total?: number; observedAt: Instant }
interface EditorialListQuery { type?: TypeKey; locale?: Locale; status?: PublisherStatus; search?: string;
  filters?: Record<string,string>; order?: string; limit?: number; cursor?: string; ownerGroupId?: string }
interface PublisherReceipt { requestId: RequestId; operation: string; scope: PublisherScope;
  outcome: 'committed'|'rejected'|'failed'|'cancelled'|'pending'|'uncertain';
  documentId?: PublisherId; locale?: Locale; version?: number; digest?: Digest;
  watermark?: number; checkpointId?: PublisherId; workId?: PublisherId; reason?: string;
  recordedAt: Instant; correlationId: CorrelationId }
interface ImportReport { digest: Digest; problems: { item: string; code: string }[]; collisions: string[]; losses: string[] }
type StructuredFormat = 'json'|'csv'|'tsv'|'xlsx'|'ods'|'pdf'|'svg'|'png'|'jpeg'
interface ImportMapping { delimiter?: ','|'\t'; header?: boolean; columns?: readonly { index: number;
  kind: 'text'|'number'|'boolean'|'date'|'datetime'|'formula' }[] }
interface ImportInput { type: TypeKey; format: 'json'|'csv'|'tsv'; formatVersion: 1; bytes: Uint8Array; mapping?: ImportMapping }
interface StructuredExportInput { documentId: PublisherId; version: number; locale?: Locale; format: StructuredFormat;
  sheetId?: string; options?: { formulaMode?: 'values'|'formulas'; dateMode?: 'iso-text'|'native';
    raster?: { dpi?: number; jpegQuality?: number; background?: string } };
  approvedLosses: readonly string[] }
interface StructuredExportResult { bytes: Uint8Array; mediaType: string; digest?: Digest; sourceVersion: number; losses: string[] }
interface Eligibility { outcome: 'permitted'|'held'|'refused'|'pending'|'unknown'; reasons: string[];
  evidence: { owner: string; ref: string; observedAt: Instant; validUntil: Instant }[] }
```

Source content fields are complete values, not partial patches. The built-in opt-in definitions are selected using public `definePublisherWorkbookType(type: TypeKey, label: { one: string; many: string })` and `definePublisherWhiteboardType(type: TypeKey, label: { one: string; many: string })` returning the existing Publisher type declaration accepted by registration; they register strict fields `{ workbook: Workbook }` or `{ whiteboard: Whiteboard }` under the ordinary document envelope (no new document master). Type descriptors advertise content kind and owner-validated defaults. Owner's calculated results are separate from author input. Existing host-declared types retain their fields. Type descriptors expose only the registered eligible schema (JSON Schema data: bounds, constraints, requiredness and declared metadata); a formatted field uses Rich Text version 1. Defaults are owner-validated. No remote schema execution. Current access and lifecycle determine allowed actions independently; `may` is a hint, never a grant. Approval status and eligibility are revision-bound, not inferred from the lifecycle enum. Every version read must respect current visibility. History is paged with scoped cursor. List filters and sort must be owner-declared; default page size 25, maximum 100, no incomplete counts. Scope is server-derived, never supplied in a browser body; enforce installation, tenant, site and owner group independently.

### Collaborative authoring

One working session per scope, document, locale and base revision. Publisher owns it. A checkpoint is a recoverable draft, not a revision; only `commitSession` creates one. No editor-specific merge format is authoritative.

```ts
type SessionState = 'active' | 'disconnected' | 'rebase-required' | 'closed'
interface Session { id: PublisherId; documentId: PublisherId; locale: Locale; formatVersion: 1
  baseVersion: number; epoch: number; state: SessionState; watermark: number
  checkpointId?: PublisherId; lastActivityAt: Instant; scope: PublisherScope }
interface Participant { id: PublisherId; identityId: PublisherId; lastHeartbeat: Instant; mode: 'read' | 'edit'; expiresAt: Instant
  cursor?: EditPath }
type EditPath = readonly (string | { id: string })[]   // field names and stable entry ids
type EditOperation =
  | { op: 'replace'; path: EditPath; expected: unknown; value: unknown }
  | { op: 'insert'; path: EditPath; beforeId: string | null; value: { id: string } & Record<string, unknown> }
  | { op: 'remove'; path: EditPath; id: string }
  | { op: 'move'; path: EditPath; id: string; beforeId: string | null }
  | { op: 'text'; path: EditPath; offset: number; expected: string; value: string }  // code points
  | { op: 'cell'; sheetId: string; rowId: string; columnId: string; expected: Cell | null; value: Cell | null }
  | { op: 'sort-rows'; sheetId: string; rowIds: string[] }
  | { op: 'group'; groupId: string; childIds: string[] }
  | { op: 'ungroup'; groupId: string }
interface Update { requestId: RequestId; epoch: number; baseWatermark: number; operations: EditOperation[] }
interface Checkpoint { id: PublisherId; sessionId: PublisherId; epoch: number; baseVersion: number
  watermark: number; digest: Digest; createdAt: Instant; identityId: PublisherId }
type SessionSnapshot = { session: Session; participant: Participant; content: PublisherContent; recovery?: { durableWatermark: number; lostAfterWatermark: boolean }; calculations?: CellResult[] }
type StreamEvent =
  | { kind: 'snapshot'; epoch: number; watermark: number; content: PublisherContent; calculations?: CellResult[] }
  | { kind: 'accepted-update'; epoch: number; watermark: number; operations: EditOperation[]; identityId: PublisherId; requestId: RequestId; calculations?: CellResult[] }
  | { kind: 'presence'; epoch: number; participants: Participant[] }
  | { kind: 'checkpoint-confirmed'; epoch: number; checkpoint: Checkpoint }
  | { kind: 'committed'; epoch: number; version: number; digest: Digest }
  | { kind: 'rebase-required'; epoch: number; currentVersion: number }
  | { kind: 'access-lost' | 'closed'; epoch: number }
```

Guarantees:

- Join reauthorises and returns the current checkpoint or base. Read participants receive updates and cannot change anything. Permission is rechecked on every command and before every stream event; revocation ends delivery and presence.
- Updates apply atomically in server order; `watermark` increases by one per accepted update. A stale watermark rebases disjoint changes by stable identity. Concurrent insertions at one surviving anchor order by server sequence; identical changes deduplicate; overlapping replacement, editing a deleted target or incompatible structure rejects the whole update (`update-conflict`) with current authorised values. A rejected update advances nothing. Undo is an inverse update under the same checks. An update is validated structurally on arrival; full schema and constraints at checkpoint and commit.
- Checkpoints run automatically after 2 s idle and within 15 s of activity, one at a time, and persist snapshot, watermark, digest and receipt atomically before acknowledging. They change no revision, approval, address or event.
- Review and publication use committed revisions only: while a session holds accepted uncommitted edits, `submit` and `publish` are refused (`session-stale`).
- When the last participant leaves, the latest valid snapshot is checkpointed while authority and retention allow; otherwise the last durable watermark and the loss are reported. A change of trusted context closes streams and voids private cursors and previews.
- Commit needs the latest checkpoint at the current watermark and an unchanged base. It creates the next revision (or returns the current one if unchanged), invalidates approval of the old digest and writes `publisher.collaboration-committed` and `publisher.document-saved`.
- A save, restore, erasure or lifecycle change to the base moves the session to `rebase-required` or `closed`; a stale checkpoint never overwrites. `resolveSessionConflict` takes a resolved candidate with the expected current version and starts a new epoch.
- Lost unchecked edits are reported as lost, never claimed as saved. Retain the last checkpoint 7 days after last activity; receipts at least 7 days. Erasure or revocation destroys recoverable content subject to holds.
- Limits: 20 participants, 20 updates/s each (burst 40), 64 KiB per update, 2 MiB snapshot, 100 pending operations or 1 MiB per participant, 30 s heartbeat, 90 s presence expiry, replay of the last 100 operations or 1 MiB, 30 s command deadline. Excess is `limit-exceeded` or `limit-invalid`, never truncated.

### Workbooks and whiteboards

Types with `content: 'workbook'` or `'whiteboard'` hold the structure below as their content, under the ordinary envelope and lifecycle. Unknown fields or versions, bad references, containment cycles, non-finite numbers and excess are refused.

```ts
interface Workbook { formatVersion: 1; title: string /* 1–200 */; sheets: Sheet[] /* 1–20 */ }
interface Sheet { id: string; name: string /* 1–80, unique ignoring case */
  rows: Dimension[] /* 1–10,000 */; columns: Dimension[] /* 1–256 */
  cells: Cell[]; frozenRows?: number; frozenColumns?: number }
interface Dimension { id: string; size?: number }        // positive, finite
type Cell = { rowId: string; columnId: string; style?: CellStyle } & (
  | { kind: 'text'; value: string /* ≤10,000 */ } | { kind: 'number'; value: number }
  | { kind: 'boolean'; value: boolean } | { kind: 'date' | 'datetime'; value: string }
  | { kind: 'formula'; value: { version: 1; expression: Expr } })
interface CellStyle { numberFormat?: 'general' | 'integer' | 'decimal' | 'percent' | 'date' | 'datetime'
  decimalPlaces?: number /* 0–10 */; bold?: boolean; italic?: boolean
  align?: 'start' | 'centre' | 'end'; foreground?: Colour; background?: Colour }
type Colour = string                                     // /^#[0-9a-f]{6}$/
interface CellRef { sheetId: string; rowId: string; columnId: string; rowAbsolute: boolean; columnAbsolute: boolean }
type Expr =
  | { op: 'number'; value: number } | { op: 'text'; value: string } | { op: 'boolean'; value: boolean }
  | { op: 'ref'; ref: CellRef } | { op: 'range'; from: CellRef; to: CellRef }
  | { op: 'unary'; operator: '+' | '-'; operand: Expr }
  | { op: 'binary'; operator: '+' | '-' | '*' | '/' | '^' | '=' | '!=' | '<' | '<=' | '>' | '>=' | '&'; left: Expr; right: Expr }
  | { op: 'call'; name: 'SUM' | 'AVERAGE' | 'MIN' | 'MAX' | 'COUNT' | 'IF' | 'AND' | 'OR' | 'NOT' | 'ABS' | 'ROUND'; args: Expr[] }
type CellResult = { sheetId: string; rowId: string; columnId: string; calculationVersion: 1 } & (
  { kind: 'blank' } | { kind: 'number'; value: number } | { kind: 'text' | 'date' | 'datetime'; value: string }
  | { kind: 'boolean'; value: boolean } | { kind: 'error'; value: 'DIV0' | 'REF' | 'VALUE' | 'NUM' | 'CYCLE' | 'LIMIT' })
```

- Bounds: 100,000 populated cells; a formula at most 1,024 nodes, 32 levels and 10,000 referenced cells; 1,000,000 evaluation steps per snapshot (`LIMIT`). A new workbook has one sheet, row and column.
- Precedence, highest first: grouping, call, reference; `^` (right associative); unary; `* /`; `+ -`; `&`; comparisons (not chained). A1 text is a display derived from current order; editors parse it into `Expr`.
- IEEE 754 binary64, −0 as 0, ÷0 `DIV0`, non-finite `NUM`; `ROUND(x, 0–10)` ties away from zero. No implicit conversion; blank is 0 in arithmetic. Aggregates read ranges row then column, ignore blanks, text, booleans and dates, propagate errors; `COUNT` counts numbers; empty `SUM` is 0, others `DIV0`. `IF`, `AND`, `OR` short-circuit; comparisons need like types; mismatch `VALUE`. No time, randomness, links, macros, network or user functions.
- Results are derived by the server and never accepted as input. Errors may be saved and are disclosed on publication, never replaced by a number.
- Row and column ids survive reorder; sorting moves whole rows in one operation; copy translates relative parts and yields `REF` out of bounds; deleting a referenced dimension yields `REF`.

```ts
interface Whiteboard { formatVersion: 1; title: string /* 1–200 */; description: string /* ≤10,000 */
  objects: BoardObject[] /* 0–5,000, back to front */ }
interface Geometry { x: number; y: number; width: number; height: number; rotation: number }
type Endpoint = { x: number; y: number } | { objectId: string; anchorX: number; anchorY: number }
type BoardObject = { id: string; geometry: Geometry; label?: string; description?: string; style?: BoardStyle } & (
  | { kind: 'text'; text: string } | { kind: 'rectangle' | 'ellipse' }
  | { kind: 'line' | 'connector'; from: Endpoint; to: Endpoint }
  | { kind: 'stroke'; points: { x: number; y: number }[] }
  | { kind: 'media'; assetId: string; alt: string /* not blank */ }
  | { kind: 'group'; childIds: string[] })
interface BoardStyle { strokeWidth?: number /* 0–100 */; fill?: Colour; stroke?: Colour
  opacity?: number /* 0–1 */; fontSize?: number /* 8–200 */; align?: 'start' | 'centre' | 'end' }
```

Coordinates |x|, |y| ≤1,000,000; sizes >0 and ≤1,000,000; rotation in [0, 360); anchors 0–1; 100,000 stroke points and 10,000 connector endpoints in total. Each object is in at most one group, without cycles; deleting one removes or rewires its connectors and group membership in the same operation.

Exchange: lossless versioned UTF-8 JSON (content and accessible metadata only). Workbooks also CSV (RFC 4180) and TSV, one sheet, text by default with opt-in typed columns; export prefixes values starting `=`, `+`, `-`, `@` or a control character with `'` and reports every loss. With `fileGenerator`, a chosen revision also exports to XLSX or ODS (workbook) and PDF, SVG, PNG or JPEG (board) after explicit loss approval. No import of XLSX, ODS or graphics.

### Owner-bound typed operations and exact transport

```ts
type EditorDocumentKey = { documentId: PublisherId; locale?: Locale }
type EditorSessionKey = EditorDocumentKey & { sessionId: PublisherId }
type JoinInput = EditorDocumentKey & { mode: 'read'|'edit'; formatVersion: 1; epoch?: number; afterWatermark?: number }
type StreamInput = EditorSessionKey & { epoch: number; afterWatermark: number }
type PresenceInput = EditorSessionKey & { epoch: number; requestId: RequestId; cursor?: EditPath }
type CheckpointInput = EditorSessionKey & { epoch: number; expectedVersion: number; watermark: number; requestId: RequestId }
type CommitInput = CheckpointInput & { checkpointId: PublisherId }
type RebaseInput = CheckpointInput & { candidate: PublisherContentInput }
type LeaveInput = EditorSessionKey & { epoch: number; requestId: RequestId }
interface EditorialClient {
  readonly contractVersion: 2
  listDocumentTypes(input?: { type?: TypeKey }, signal?: AbortSignal): Promise<PublisherTypeView[]>
  listDocuments(input: EditorialListQuery, signal?: AbortSignal): Promise<EditorialPage<PublisherDocument>>
  getDocument(input: EditorDocumentKey & { version?: number }, signal?: AbortSignal): Promise<PublisherDocument>
  listHistory(input: EditorDocumentKey & { cursor?: string; limit?: number }, signal?: AbortSignal): Promise<EditorialPage<PublisherVersion>>
  getImpact(input: EditorDocumentKey, signal?: AbortSignal): Promise<{ impactRevision: string; count: number; backlinks: PublisherBacklink[] }>
  getPreview(input: EditorDocumentKey & { version: number }, signal?: AbortSignal): Promise<PublisherRendered>
  eligibility(input: EditorDocumentKey & { version: number; digest: Digest; action: 'publish'|'submit'; at?: Instant }, signal?: AbortSignal): Promise<Eligibility>
  createDocument(input: { type: TypeKey; content: PublisherContentInput; requestId: RequestId; provenance?: PublisherProvenance; ownerGroupId?: string }, signal?: AbortSignal): Promise<PublisherReceipt>
  transitionDocument(input: EditorDocumentKey & { request: PublisherActionRequestInput }, signal?: AbortSignal): Promise<PublisherReceipt>
  deleteDocument(input: EditorDocumentKey & { expectedVersion: number; requestId: RequestId; acknowledgedLinks: number; impactRevision: string; purpose?: string }, signal?: AbortSignal): Promise<PublisherReceipt>
  getCreationReceipt(input: { type: TypeKey; requestId: RequestId }, signal?: AbortSignal): Promise<PublisherReceipt | null>
  getReceipt(input: EditorDocumentKey & { requestId: RequestId }, signal?: AbortSignal): Promise<PublisherReceipt | null>
  joinSession(input: JoinInput, signal?: AbortSignal): Promise<SessionSnapshot>
  subscribeSession(input: StreamInput, signal?: AbortSignal): AsyncIterable<StreamEvent>
  applyUpdate(input: EditorSessionKey & Update, signal?: AbortSignal): Promise<PublisherReceipt>
  updatePresence(input: PresenceInput, signal?: AbortSignal): Promise<Participant>
  checkpoint(input: CheckpointInput, signal?: AbortSignal): Promise<Checkpoint>
  commitSession(input: CommitInput, signal?: AbortSignal): Promise<PublisherReceipt>
  resolveSessionConflict(input: RebaseInput, signal?: AbortSignal): Promise<SessionSnapshot>
  leaveSession(input: LeaveInput, signal?: AbortSignal): Promise<PublisherReceipt>
  inspectStructuredImport(input: ImportInput, signal?: AbortSignal): Promise<ImportReport>
  commitStructuredImport(input: ImportInput & { digest: Digest; approvedLosses: readonly string[]; requestId: RequestId }, signal?: AbortSignal): Promise<PublisherReceipt>
  exportStructuredDocument(input: StructuredExportInput, signal?: AbortSignal): Promise<StructuredExportResult>
}
type EditorialActing = { siteId: SiteId; subject: PublisherSubject; correlationId: CorrelationId }
```

Server-side named functions in the table take `EditorialActing & input` and optional AbortSignal, return the exact corresponding client result (stream is AsyncIterable). Server resolves/validates subject, site and scope, not request claims. The target client binds correlation to the current authenticated request, and sends correlation UUID in x-correlation-id. All source failures throw PublisherFailure with safe code/reason, except qualified receipts and stream closure. No typed authority bypass. Paths relative to /api/publisher. Path IDs omitted from body/query; JSON keys as typed (transition body is the request, not a nested request). GET inputs are query parameters, object filters encoded as strict JSON under filters; numeric query values decimal; locale omitted selects source variant. Existing routes/response shapes remain compatible: new editorial projections selected by explicit `X-Publisher-Contract: editorial-2`, not silently changing legacy callers. A server adapter uses same owner functions when HTTP disabled. No private implementation access.

| Client | Server | HTTP | Permission suffix |
|---|---|---|---|
| listDocumentTypes | listPublisherDocumentTypes | GET /admin/types (type optional) | view-draft or edit |
| listDocuments | listPublisherDocumentsPage | GET /admin/documents | view-draft |
| getDocument | getPublisherDocumentEditorial | GET /admin/documents/{documentId} | view-draft |
| listHistory | listPublisherHistoryPage | GET /admin/documents/{documentId}/history | view-draft |
| getImpact | getPublisherImpact | GET /admin/documents/{documentId}/backlinks | view-draft |
| getPreview | getPublisherPreview | GET /admin/documents/{documentId}/preview | view-draft |
| eligibility | evaluatePublicationEligibility | POST /admin/documents/{documentId}/eligibility | publish or delegated review |
| createDocument | createPublisherDocumentEditorial | POST /admin/documents | edit |
| transitionDocument | transitionPublisherDocumentEditorial | POST /admin/documents/{documentId}/actions | per action |
| deleteDocument | deletePublisherDocumentEditorial | DELETE /admin/documents/{documentId} | delete |
| getCreationReceipt | getPublisherCreationReceipt | GET /admin/receipts/{requestId} | edit and originating receipt authority |
| getReceipt | getPublisherReceipt | GET /admin/documents/{documentId}/receipts/{requestId} | view-draft and receipt authority |
| joinSession | joinPublisherSession | POST /admin/documents/{documentId}/sessions | view-draft; edit for write |
| subscribeSession | subscribePublisherSession | GET /admin/documents/{documentId}/sessions/{sessionId}/stream | live membership, view-draft |
| applyUpdate | applyPublisherUpdate | POST /admin/documents/{documentId}/sessions/{sessionId}/updates | edit |
| updatePresence | updatePublisherPresence | POST /admin/documents/{documentId}/sessions/{sessionId}/presence | view-draft, live membership |
| checkpoint | checkpointPublisherSession | POST /admin/documents/{documentId}/sessions/{sessionId}/checkpoints | edit |
| commitSession | commitPublisherSession | POST /admin/documents/{documentId}/sessions/{sessionId}/commits | edit |
| resolveSessionConflict | resolveSessionConflict | POST /admin/documents/{documentId}/sessions/{sessionId}/rebase | edit |
| leaveSession | leavePublisherSession | DELETE /admin/documents/{documentId}/sessions/{sessionId}/participants/self | live membership |
| inspectStructuredImport | inspectStructuredImport | POST /admin/structured-documents/imports/inspect | edit |
| commitStructuredImport | commitStructuredImport | POST /admin/structured-documents/imports/commit | edit |
| exportStructuredDocument | exportStructuredDocument | GET /admin/documents/{documentId}/export | view-draft and disclosure |

HTTP success 200, create 201, durable pending 202; errors unchanged (429 throttled additionally). SSE event name = StreamEvent.kind, JSON data = StreamEvent, id = watermark where applicable; heartbeats have no protected content, close on context loss; subscribe with afterWatermark and epoch; snapshot on replay gap. Mutation arguments strictly validated: requestId uniqueness scoped by principal/resource/operation; duplicate different payload conflicts request-mismatch. Import bytes wire are base64 encoded UTF-8 native JSON/CSV/TSV in bytes field; decode before bounded parsing, check size and inspection digest; no partial import. Export uses JSON response with bytes base64 and the typed result metadata, released only after exact revision and final owner authorisation; client decodes into Uint8Array. No endpoint exposes provider credentials. Session errors: session-expired, session-stale, version-stale, update-conflict, checkpoint-stale, request-mismatch (409; reconcile, no blind retry); unsupported-format, invalid-update, limit-invalid (400); limit-exceeded (429 temporary limit); unavailable (503); concealed absence 404. A transport failure after dispatch without a receipt remains uncertain. Confirmed reads cannot prove a missing receipt rolled back. If create or structured import timed out before an ID was known, use getCreationReceipt (type and requestId); the source rechecks the originating scope, principal and operation. No disclosure of a document ID to another user or scope. Null is concealed absence/unknown, not rollback. Every protected response no-store and preview noindex, no-referrer, no-frame. HTTP disablement remains plain 404; no route guessing.

Exact-revision getPreview may include exportOptions computed from the current authorised owner mode and Export's discoverFiles result. Omitted or unavailable generated formats must not be offered; native formats remain available when the owner confirms them. RequiredLosses is advisory until exact export confirmation; recheck capability, revision, permission and approved losses on release. Native imports validate destination type, locale, reference eligibility, approved mapping, inspection digest and losses; remap internal stable references as needed and create one new draft without inherited authority/approvals. CSV/TSV source grammar and loss disclosure in specialist section. Generated-file exports use Export version 1 `discover-files` and `generate-file` for source-scoped workbook/visual/document projection: validate exact source-calculated values and formula mapping, approval of formula-values/other losses, verified bytes/digest and recheck authority before release. Native JSON and CSV/TSV remain independent when generated formats absent. No direct browser renderer bypass.

The consuming Editor owns visual interaction only. It converts canonical owner values losslessly, retains unknown uneditable fields, never constructs authority or edits another scope. The source owns all merge/operation, checkpoint, calculation and life cycle semantics. Contract doubles reproduce scope concealment, permit/deny, deduplication, accepted vs durable vs committed, replay/expiry, failure and uncertainty; no runtime production bypass. Real-provider implementation evidence remains future work.

## 38. Content Security source screening cooperation (compatibility 1) **[T]**

This additive target binding applies only where the source design mandates screening; no claim of operational availability or new source business API. The source composes Content Security's `@nuxt-layers/content-security/contracts` type-only declarations `SourceInspectionPort`, `Scope`, `Material`, `Grant`, `ContentSecurityService`, `ContentSecurityEvent` and `SourceNotice` (or structurally conforming projections); actual service is injected, not a private or reverse package import. The source registers its scoped grant contribution at composition. `open(c,{scope,material,grant,deadline})` verifies exact owner, revision, bytes, recipient/purpose, authority, applicability and expiry; returns only the authorised bounded immutable stream or failure. `release(c,grant)` revokes/disposes only actual temporary source access, returns confirmed receipt or unknown; no invented remote erasure. Direct ephemeral input cannot promise async reopen unless current qualified immutable custody exists. No normal admission or preview before applicable successful check. Source independently gates both stages using requestAssessment/getEligibility, requires satisfied, complete, current, no indicator and unexpired evidence for exact input; applies its own authorisation, business, moderation and procedure conditions before commitment. Reject changed revision or policy and all stale/unsupported/unknown mandatory checks. Subscribe only to authorised committed assessment/invalidation facts; deduplicate eventId, reconcile sequence gaps via listInvalidations and current query, emit authenticated scope-bound change/deletion/revocation notices and fence immediately. No runtime cycle or private table. Publisher binds the document/revision or independently assessed variant, not its published address. Publication and preview follow its own approval and disclosure.
