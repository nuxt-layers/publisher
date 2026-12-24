# Publisher Host Contract

> **In short:** everything a host needs to install, compose and use Publisher, and nothing else (ADR-0012 §6). Publisher keeps documents of the types a host registers, moves them from draft to published, gives them addresses, and serves them; it draws nothing and decides nothing about who may act. Maintainers' detail lives under `docs/`; this page is complete without it.

## Install

```json
"@nuxt-layers/publisher": "github:nuxt-layers/publisher#master"
```

`extends: ['@nuxt-layers/publisher']` in `nuxt.config.ts`. One server plugin, one call (`composePublisher` and the server functions are auto-imported):

```ts
import { postsType } from '../content-types' // the host's own declarations

export default defineNitroPlugin(async () => {
  const { tasks } = await composePublisher({
    pool, // a pg pool; optionally migrationPool, schema, runtimeRole
    types: [postsType],
    resolveCaller, // ADR-0012: event → { tenantId, subjectId | null, ... }
    resolveSite: event => siteIdFor(event), // a constant for one site; needed for the HTTP API
    decide, // ADR-0012: (user, action, resource) → { allowed, reason? }
    approval, // only with `approval` types
    publish: events => bus.publish(events), // optional: without it events stay in the outbox
  })
  scheduler.add(tasks) // maintenance every minute; the event relay when `publish` is given
})
```

It runs Publisher's migrations and checks the composition, failing at start-up if anything required is missing. For tests, `createPublisherFakes()` from `@nuxt-layers/publisher/testing` gives every service as `fakes.options`; it is refused outside tests. `examples/minimal-host` in this repository is a complete, working host in 17 lines. `siteIdFor`, `bus` and `scheduler` above stand for the host's own code.

## Settings

| Setting | Default | Does |
|---|---|---|
| `runtimeConfig.publisher.api.enabled` (`NUXT_PUBLISHER_API_ENABLED`) | `true` | `false` switches the HTTP API off: every `/api/publisher/*` request answers a plain 404 before any port is asked, as if absent. Server functions still work |
| `schema` (a `composePublisher` option) | `publisher` | The PostgreSQL schema the layer owns |
| `migrationPool`, `runtimeRole` (options) | The runtime pool; none | Run migrations as another role and grant the runtime role |
| Each type's `personalData.retentionDays` | None | 30 to 2,190 days to keep superseded versions of a personal-data type |

The layer reads no other environment variable. Document types are code the host registers, never settings.

## Host passes

| Need | Shared shape (ADR-0012 §2) | What Publisher takes | Filled by |
|---|---|---|---|
| Database | A `pg` pool; the layer owns its schema | `pool`, and optionally `migrationPool`, `schema` (default `publisher`) and `runtimeRole`. Migrations run inside `composePublisher` | The host |
| Document types | Not a shared shape | `types`, each from `definePublisherDocumentType`, with `type`, `label`, `fields` (a `z.strictObject`, every string and array bounded), `address`, `listing`, `lifecycle`, `personalData`. No default type | The host |
| Caller | `resolveCaller(event)` | `resolveCaller(event)` → `{ tenantId, subjectId \| null, ... }`; `null`, or a `null` subject, is nobody signed in. Publisher records `subjectId` (a UUIDv7) as who acted and passes the rest to `decide` untouched. `resolveSite(event)` → the site id or `null`, needed for the HTTP API | `authentication`; the site from `site-hosting`, or the host until it exists |
| Access | `decide(caller, action, resource)` | `decide(user, action, { siteId, type, documentId \| null })` → `{ allowed, reason? }`, where `action` is a permission such as `publisher.<type>.publish`. `reason: 'step-up'` becomes `insufficient-assurance`. Required | `authorisation` |
| Approval | Not a shared shape | `approval`, for types with `lifecycle.approval`: `request({ siteId, documentId, type, version, digest, permission, requesterId, correlationId })` → `{ approvalId }`; `decision({ approvalId })` → `{ state, digest }`. Publishes only on `approved` for that exact digest; who approves is the approvals process's rule | `workflow`, or the host until it exists |
| Policy | Not a shared shape | Optional `policy`, a `PublisherPolicy` (later `policy-map`): `isHeld({ siteId, documentId, type })` → `boolean`. Anything but `false` refuses a delete (`held`). Without it, nothing is held | `policy-map` |
| Mail | `send(...)` | None: the layer sends nothing | — |
| Events | The outbox, drained by `relay()` | Optional `publish(events)`: the relay task sends events to it, at least once, in order. Without it, events stay in the outbox | `events-queue`, or the host |
| Scheduled work | `tasks: { name, every, run }[]` | `composePublisher` answers `tasks`: `publisher-maintenance` every minute (scheduled publishing and archiving, retention), and `publisher-relay` every minute when `publish` is given. Both idempotent; never endpoints | `scheduler`, or the host |
| Clock | `now()`, system clock by default | Optional `now()` → a `Date` or an ISO 8601 UTC string; anything else fails closed as `unavailable` | `clock`, or the system clock |
| Assets, titles | Not shared shapes | Optional. `assets.resolve({ siteId, assetIds })` → an object keyed by every asset id asked, each `{ url, width?, height? }` or `null` when unknown. `url` must be an `https:` address or a site path, and `width` and `height` positive integers; anything else, or a missing id, is answered as `null` in the rendered document's `links.assets`; without it images are refused. `titleTemplate.format({ siteId, title, type, locale })` → the page and feed title, e.g. Configuration's `seo.title-template`; without it titles stand alone | `media` or the host's asset store; `configuration` or the host |

Every service rejects on failure; the layer then answers `unavailable`, never a partial answer. Each row is a requirement on the layer that fills it: until that layer exists, the host fills it, and `createPublisherFakes()` stands in for all of them in tests.

## Client and server functions

| Side | Function | Does |
|---|---|---|
| Server | `composePublisher(options)` | The one call, at start-up (see Install); answers `{ tasks }` |
| Client | `usePublisher()` | Calls the HTTP API: `resolve(path, preview)`, `list(query)`, `types()`, `documents(query)`, `document(id, version?)`, `history(id)`, `backlinks(id)`, `create(type, content)`, `act(id, action)`, `remove(id, expectedVersion)`. Decides nothing; `publisherErrorOf(error)` reads `{ code, reason? }` |
| Server | `createPublisherDocument({ siteId, subject, correlationId, type, content })` | A draft at version 1 |
| Server | `transitionPublisherDocument({ siteId, subject, correlationId, documentId, request })` | One action: `save`, `submit`, `withdraw`, `publish` (`publishAt?`, `unpublishAt?`), `unpublish`, `archive` (both with `acknowledgedLinks`), `reopen`, `restore` (`version`); each with `expectedVersion` |
| Server | `deletePublisherDocument({ siteId, subject, correlationId, documentId, expectedVersion })` | Deletes the document with every version, link, history and redirect; `{ versions }`. Needs `delete`; refused while held |
| Server | `resolvePublisherPath({ siteId, path, viewer?, preview? })` | `{ kind: 'document', rendered }`, `{ kind: 'redirect', to, status: 301 }` or `{ kind: 'none' }` |
| Server | `getPublishedDocument`, `listPublishedDocuments`, `getPublisherFeed`, `listPublisherSitemapEntries` | One document (by path or id), a listing (up to 100, equality filters), RSS or Atom, sitemap paths |
| Server only | `getPublisherAddresses({ siteId, documentId })` | `{ current, former[] }` for a published document, for `seo` and search; nothing otherwise |
| Server | `getPublisherDocument`, `listPublisherDocuments`, `listPublisherHistory`, `listPublisherBacklinks` | Administration reads, under `view-draft` |
| Server only | `exportPublisherContent`, `importPublisherContent` | A site's bundle out and in; import is also how a host seeds content |
| Server only | `exportPublisherPersonData({ identityId })`, `erasePublisherPerson({ identityId, correlationId })` | When a person asks for their data or its erasure (the host decides when) |

The HTTP API, under `/api/publisher`: `GET /resolve`, `GET /documents`, `GET /feeds/{type}/rss` and `/atom` for anyone; `GET /admin/types`, `GET`/`POST /admin/documents`, `GET /admin/documents/{id}`, `POST /admin/documents/{id}/actions`, `DELETE /admin/documents/{id}` (`{ expectedVersion }`), `GET .../history`, `.../backlinks`, `.../preview` for the signed in.

**The editor slot.** `GET /admin/types` (`usePublisher().types()`) answers each type the user may touch with its `label`, `address`, `schema` (the fields as JSON Schema) and `richTextFields` (`{ path, profile, max }`), and what the user `may` do. `content-editor` plugs in there: it builds the form from that answer and saves through `create` and `act`. Plain form controls work too: the server checks every save.

Errors are `{ code, reason? }`: `unauthenticated` 401, `forbidden` 403, `not-found` 404, `insufficient-assurance` 403, `validation-failed` 400 (a content problem such as `not-in-profile`, `image-without-alt`, `unknown-type`), `conflict` 409 (`version-stale`, `invalid-transition`, `address-taken`, `review-required`, `approval-missing`, `consent-missing`, `scheduling-disabled`, `still-linked`, `held`, `erased`), `unavailable` 503. A server function throws `PublisherFailure` with the same `code` and `reason`.

## Permissions

Four per registered type, from `publisherPermissions(usePublisherRegistry())`, for Authorisation's catalogue, which sets each one's risk and step-up. Approvers are the approvals process's rule.

| Permission | Allows |
|---|---|
| `publisher.<type>.view-draft` | Drafts, history, backlinks, administration lists, previews |
| `publisher.<type>.edit` | Create, save, submit, withdraw, reopen, restore |
| `publisher.<type>.publish` | Publish, schedule, unpublish, archive |
| `publisher.<type>.delete` | Delete a document with every version |

## Screens

None. Publisher is fully headless (ADR-0009, in [Resources](RESOURCES.md)): no pages, routes, components, styles or message catalogue, so there is nothing to move or switch off. The host owns every route, including the catch-all that resolves addresses, draws content with `ui`'s rich-text renderer or its own, and takes editing from `content-editor` through the editor slot.

## Headless surface

A screen the host draws must still:

- take the signed-in person and the site only from the server's resolvers, never from a request; decide nothing, since every action is decided again on the server;
- send every action with the `expectedVersion` the editor saw, reloading on `version-stale`;
- show `unpublish` and `archive` only after showing the backlinks, and send their count as `acknowledgedLinks`;
- answer `{ kind: 'redirect' }` with a 301 to `to`, and `{ kind: 'none' }` or `not-found` with a 404, the same for a hidden document as for a missing one;
- draw each `richText` field (`{ path, profile, nodes }`) from its safe tree, with links and images through the answer's `links`; never as HTML, and never parse a field as markup;
- set title, description, canonical URL, Open Graph and `noindex` on a preview from the answer's `head`;
- name people (`authors`) only through Profile's lookup: the layer holds identity identifiers only;
- never let administration screens be framed, cached or sent as a Referer (`frame-ancestors 'none'`, `Cache-Control: no-store`, `Referrer-Policy: no-referrer`); one `<main>` per screen; accessibility tested in light and dark mode.

## You will hit this

- **Hidden is absent.** A draft, an erased document, a document on another site and a preview without `view-draft` all answer exactly as a missing one: `null`, `{ kind: 'none' }`, HTTP 404. `forbidden` never says whether a document exists.
- **Rich text is a safe tree.** Answers carry `rich-text` nodes, never HTML. Raw HTML in a field is its text; only `https:`, `mailto:`, `doc:`, `asset:` and site-relative links survive. Images must be `asset:` with alt text, and are refused without an asset resolver.
- **The API can be off.** With `NUXT_PUBLISHER_API_ENABLED=false` the client's calls 404; use the server functions. On, state-changing requests need an `Origin` on the request's own host.
- Documents, people and events are lower-case UUIDv7; `correlationId` is any lower-case UUID the host issues. A site id is lower-case letters, digits and `-`, up to 64.
- A type key is lower-case ASCII with `-`, 1 to 40, starting with a letter. A slug is up to 8 `/`-separated segments of `[a-z0-9]` words joined by `-`, at most 200 characters. Paths are unique per site among published documents, across types and locales (`address-taken` on publishing; drafts may share).
- Saving after submitting asks for approval again: consent binds to the version's digest.
- Content from people who are not editors is the host's to take in (later `workflow`): it creates an ordinary draft as a service user, and an editor publishes it.
- Personal-data types need the consent field before publishing (`consent-missing`); their subject and consent fields never reach a reader.
- A missing required port throws `PublisherCompositionError` at first use; nothing falls back, and there is no in-memory store. Stored documents of a type the host stopped registering fail `composePublisher` at start-up.
- Your lockfile must record `@nuxt-layers/rich-text` as its `codeload.github.com` tarball, never `git@github.com`.
- Events carry identifiers, codes, counts and times only: read content through the server functions, and addresses through `getPublisherAddresses`. The types: `publisher.document-created`, `document-saved`, `review-requested`, `review-withdrawn`, `document-scheduled`, `document-published`, `document-unpublished`, `document-reopened`, `address-changed`, `document-deleted`, `person-erased`, `content-imported` and `retention-applied`.
- **Storage.** Publisher stores only in its own PostgreSQL schema (documents, versions, links, redirects, the event outbox and its migrations); it sets no cookies and uses no browser storage. The host decides the notices and consent this needs where it operates; `STORAGE-REGISTER.md` has the detail.
- Server functions name the user `subject`: the result of `resolveCaller`, with `subjectId` as `identityId`.


## Privacy effective publication binding (target, additive)

The publication-query interface exposes this scoped server projection. Resolve the exact publication reference against Publisher's current effective publication (not draft, schedule, withdrawn, superseded or restricted), site scope, immutable published content revision, language and effective instant. The Privacy-owned activity/purpose binding is a consumer assertion to be checked against the requested reference, not a Publisher policy or grant. Return original published source ref/revision, BCP 47 language and effectiveFrom with observedAt/validUntil limited by current exposure authority. No fallback to a different language, revision or document; not-found/unauthorised remains refused, stale/uncertain publication returns unknown. Use existing published-document/address querying and owner version state; address alone is not publication provenance. No new browser route, publication effect, consent or legal qualification.

The following structural types are owned by this provider's public contract and need no reverse dependency on Privacy. Bind the declared facet to Privacy's matching consumer port. No context field is a credential: re-establish and check registered caller/workload, precise purpose, scope, resource, revision and expiry at the provider boundary. Reference revision is source-owned and opaque; UTC time is canonical. A verified result establishes only the observed provider fact (including verified negative states); expired, incomplete or contradictory results cannot support positive downstream use. All proposed exports are target specifications and do not claim implementation, operational acceptance or release. Existing signatures and compatibility versions remain unchanged; no alternate production fallback.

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

The composed provider exposes the matching PrivacyBinding interface via its server-only `privacy` facet (or typed binding adapter for direct-source composition). Only authorised registered owner operations are admitted. Provider-specific data and receipts remain provider-owned; mapping must preserve all negative and uncertain outcomes. Independent substitutes assert exact reference/scope/identity, refusal, stale/unknown evidence and idempotency where applicable; production activation requires accepted compatible implementation and evidence.

## Comments Engine source eligibility binding (target version 1)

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


## Editorial collaboration and structured-content facet — target compatibility 2 (additive)

This is a scoped target publication of the approved [Publisher design](https://github.com/nuxt-layers/architecture/blob/master/docs/capabilities/publisher/capability-record.md), particularly §§2.3–2.4 and 3.1–3.3. It is sufficient for Content Editor's owner-bound client and isolated substitutes. It is not an implemented or released API or a replacement for any preceding interface. Existing `usePublisher()` and server functions retain their signatures, wire formats, permissions and error meanings. The new named `editorial` member of `usePublisher()` supplies the target client below; independent server equivalents are named in the table. Consumers never write Publisher state directly. No dependency on Content Editor. Install both at accepted compatible revisions; disable managed authoring if the target facet is absent or incompatible.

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

## Content Security source screening cooperation (compatibility 1)

This additive target binding applies only where the source design mandates screening; no claim of operational availability or new source business API. The source composes Content Security's `@nuxt-layers/content-security/contracts` type-only declarations `SourceInspectionPort`, `Scope`, `Material`, `Grant`, `ContentSecurityService`, `ContentSecurityEvent` and `SourceNotice` (or structurally conforming projections); actual service is injected, not a private or reverse package import. The source registers its scoped grant contribution at composition. `open(c,{scope,material,grant,deadline})` verifies exact owner, revision, bytes, recipient/purpose, authority, applicability and expiry; returns only the authorised bounded immutable stream or failure. `release(c,grant)` revokes/disposes only actual temporary source access, returns confirmed receipt or unknown; no invented remote erasure. Direct ephemeral input cannot promise async reopen unless current qualified immutable custody exists. No normal admission or preview before applicable successful check. Source independently gates both stages using requestAssessment/getEligibility, requires satisfied, complete, current, no indicator and unexpired evidence for exact input; applies its own authorisation, business, moderation and procedure conditions before commitment. Reject changed revision or policy and all stale/unsupported/unknown mandatory checks. Subscribe only to authorised committed assessment/invalidation facts; deduplicate eventId, reconcile sequence gaps via listInvalidations and current query, emit authenticated scope-bound change/deletion/revocation notices and fence immediately. No runtime cycle or private table. Publisher binds the document/revision or independently assessed variant, not its published address. Publication and preview follow its own approval and disclosure.
