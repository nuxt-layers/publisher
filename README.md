# @nuxt-layers/publisher

Nuxt foundation layer for publishing: which version of which document is published at which address, for whom, now. It owns the lifecycle every published document shares (drafts, versions and history; review and approval; scheduled publishing and unpublishing; addresses, redirects and links between documents; safe rich text; listings and feeds) and knows nothing about what any document is. Every document type is the host's registration.

A headless platform foundation layer (ADR-0009): it draws nothing. It reaches Authorisation, the approvals process, the asset store and the title template only through ports the host supplies, and imports no other layer, only the stateless `rich-text` library.

It provides document types, versioning, approval, scheduling, addresses, links, listings, feeds, export and import and personal-data handling. Its contract also specifies locale variants, collaborative authoring, workbooks and whiteboards, restricted types and member contributions, which are not yet built: the contract marks them.

## Install

```json
"@nuxt-layers/publisher": "github:nuxt-layers/publisher#master"
```

Add it to `extends`, then compose it in one server plugin with a PostgreSQL pool, your document types, a caller resolver and an access decision. [CONTRACT.md](CONTRACT.md) §3 shows the call, and `examples/minimal-host` is a complete small host.

## Documents

[Contract](CONTRACT.md) (what consumers build against), [agent instructions](AGENTS.md), [contributing](CONTRIBUTING.md), [security](SECURITY.md), [changelog](CHANGELOG.md), [plan](PLAN.md), [resources](RESOURCES.md), [storage register](STORAGE-REGISTER.md), [threat model](docs/threat-model.md) and [maintainers' notes](docs/contracts.md). Declarations: [capability](capability.json), [infrastructure](infrastructure-requirements.json) and [toolchain](toolchain.json).

## Terms

| Term | Means |
|---|---|
| **User** | Who acts: a signed-in person, or an automated service such as an integration or a website's own server. Code calls them `subject`: the result of the host's `resolveCaller` |
| **Owner** | On whose behalf: the group a site belongs to. A private account's personal group, a club, a committee, a business, or a whole organisation. Owners never act themselves; their users do |
| **Tenant** | An organisation or account using the platform, such as a club or a company: the security and data boundary. Its people, groups and roles live in Identity and Authorisation |
| **Site** | One publishing space: a set of documents with their own addresses, belonging to one owner. The application decides where it is served: its own domain, a subdomain, or a path within the main application. Publisher keeps only the site's identifier |
| **Type** | A kind of document the application registers, such as an article, with its fields and rules |
| **Document** | One item of a type on a site, with its status and every saved version |
| **Version** | One saved, unchanging state of a document's content |
| **Status** | Where a document is in its lifecycle: draft, in review, scheduled, published or archived |
| **Address** | The path at which a published document is served on its site |

## Owns

- The lifecycle of documents of the types a host registers, and every version of each.
- The addresses of published documents, the redirects from their old addresses and the links between documents, by id.
- Checking every formatted field against its profile on save, using the shared `rich-text` format (ADR-0011), and rendering it safely.
- Listings, RSS and Atom feeds, and sitemap entries.

## Never owns

| Not here | Owned by |
|---|---|
| Any particular document type (pages, posts, menus, reviews …) | The host, by registration |
| Site name, legal entity, contacts, SEO defaults, `security.txt` | The host, from Configuration |
| The site shell, routes, every screen, contact forms and sending mail | The host, a kit or `ui` |
| Images and files | The host's asset store: the publisher holds references only |
| People's names | Profile, asked by the host's screens |
| Who may do what, and approvals | Authorisation and Workflow, through ports |
| Editing content: forms, rich-text editing, authoring | `content-editor`, or the host's own form controls; the server checks every save |

## Dependencies

Required: a PostgreSQL pool, the host's document types, a signed-in caller (Authentication) and an access decision (Authorisation). The HTTP API also needs a site resolver. Everything else, such as Workflow for approval, Media for images, Clock and Message Queue, is needed only by the features that use it: see [CONTRACT.md](CONTRACT.md) §23.

## Development

[AGENTS.md](AGENTS.md) gives the toolchain and verification commands.

## Governing decisions

ADR-0002 and ADR-0006 (persistence), ADR-0008 (delivery), ADR-0009 (headless), ADR-0010 (documents), ADR-0011 (rich text), ADR-0012 (composition) and ADR-0013 (toolchain), with the capability, security and privacy standards. [RESOURCES.md](RESOURCES.md) lists each.
