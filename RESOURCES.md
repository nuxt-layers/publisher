# Resources

The external documents this repository relies on. Other documents name these entries instead of linking outside the repository (ADR-0010). *Normative* entries bind the implementation; *Informative* entries do not. Software dependencies are resolved as ADR-0008 says, not here.

## Governing architecture

Normative. Each link is pinned to the revision reviewed; a later accepted revision still governs. The conceptual design link is pinned to the revision this contract was written from, which is proposed to the architecture repository and not yet accepted.

| Entry | Governs | Verified reference |
|---|---|---|
| Architecture instructions | Machine-assisted development entry point | [AGENTS.md](https://github.com/nuxt-layers/architecture/blob/5e3e7ae16ed7babb6fc0157a0ea11b4eca55f87e/AGENTS.md) |
| Development protocol | Development method and acceptance gates | [CONTRIBUTING.md](https://github.com/nuxt-layers/architecture/blob/5e3e7ae16ed7babb6fc0157a0ea11b4eca55f87e/CONTRIBUTING.md) |
| Publisher conceptual design | Ownership, operations, rules and acceptance | [capability-record.md](https://github.com/nuxt-layers/architecture/blob/0d8bd21519d75de4ffe947280ccfd1e34daf6370/docs/capabilities/publisher/capability-record.md) |
| Declaration schemas | Manifest, infrastructure and toolchain shapes | [README.md](https://github.com/nuxt-layers/architecture/blob/5e3e7ae16ed7babb6fc0157a0ea11b4eca55f87e/schemas/README.md) |
| ADR-0002 | The host passes a pool; Publisher owns its schema | [ADR-0002-composition-supplied-persistence-and-capability-owned-schemas.md](https://github.com/nuxt-layers/architecture/blob/5e3e7ae16ed7babb6fc0157a0ea11b4eca55f87e/docs/decisions/ADR-0002-composition-supplied-persistence-and-capability-owned-schemas.md) |
| ADR-0006 | PostgreSQL, the runtime role and the outbox | [ADR-0006-polyglot-persistence-and-data-store-security.md](https://github.com/nuxt-layers/architecture/blob/5e3e7ae16ed7babb6fc0157a0ea11b4eca55f87e/docs/decisions/ADR-0006-polyglot-persistence-and-data-store-security.md) |
| ADR-0008 | Consumers follow `master`; no release tags | [ADR-0008-independent-layer-delivery.md](https://github.com/nuxt-layers/architecture/blob/5e3e7ae16ed7babb6fc0157a0ea11b4eca55f87e/docs/decisions/ADR-0008-independent-layer-delivery.md) |
| ADR-0009 | Publisher draws nothing | [ADR-0009-headless-capability-layers.md](https://github.com/nuxt-layers/architecture/blob/5e3e7ae16ed7babb6fc0157a0ea11b4eca55f87e/docs/decisions/ADR-0009-headless-capability-layers.md) |
| ADR-0010 | Which document holds what | [ADR-0010-documentation-style.md](https://github.com/nuxt-layers/architecture/blob/5e3e7ae16ed7babb6fc0157a0ea11b4eca55f87e/docs/decisions/ADR-0010-documentation-style.md) |
| ADR-0011 | Formatted fields, help and messages | [ADR-0011-content-rich-text-help-and-internationalisation.md](https://github.com/nuxt-layers/architecture/blob/5e3e7ae16ed7babb6fc0157a0ea11b4eca55f87e/docs/decisions/ADR-0011-content-rich-text-help-and-internationalisation.md) |
| ADR-0012 | One composition call, fakes and `CONTRACT.md` | [ADR-0012-trivial-composition.md](https://github.com/nuxt-layers/architecture/blob/5e3e7ae16ed7babb6fc0157a0ea11b4eca55f87e/docs/decisions/ADR-0012-trivial-composition.md) |
| ADR-0013 | Toolchain | [ADR-0013-development-toolchain-baseline.md](https://github.com/nuxt-layers/architecture/blob/5e3e7ae16ed7babb6fc0157a0ea11b4eca55f87e/docs/decisions/ADR-0013-development-toolchain-baseline.md) |
| Capability Standard | Manifest, contract and versioning | [capability-standard.md](https://github.com/nuxt-layers/architecture/blob/5e3e7ae16ed7babb6fc0157a0ea11b4eca55f87e/docs/standards/capability-standard.md) |
| Nuxt Layer Standard | Repository layout and testing | [nuxt-layer-standard.md](https://github.com/nuxt-layers/architecture/blob/5e3e7ae16ed7babb6fc0157a0ea11b4eca55f87e/docs/standards/nuxt-layer-standard.md) |
| Engineering Standard | Quality and verification | [engineering-standard.md](https://github.com/nuxt-layers/architecture/blob/5e3e7ae16ed7babb6fc0157a0ea11b4eca55f87e/docs/standards/engineering-standard.md) |
| Security Standard | Controls followed by the [threat model](docs/threat-model.md) | [security-standard.md](https://github.com/nuxt-layers/architecture/blob/5e3e7ae16ed7babb6fc0157a0ea11b4eca55f87e/docs/standards/security-standard.md) |
| Privacy Standard | Personal data and the storage register | [privacy-standard.md](https://github.com/nuxt-layers/architecture/blob/5e3e7ae16ed7babb6fc0157a0ea11b4eca55f87e/docs/standards/privacy-standard.md) |
| Identity and Access Standard | Callers, decisions and assurance | [identity-and-access-standard.md](https://github.com/nuxt-layers/architecture/blob/5e3e7ae16ed7babb6fc0157a0ea11b4eca55f87e/docs/standards/identity-and-access-standard.md) |
| Catalogue | What Publisher owns and who builds on it | [catalogue.md](https://github.com/nuxt-layers/architecture/blob/5e3e7ae16ed7babb6fc0157a0ea11b4eca55f87e/docs/catalogue.md) |

## Shared repository resources

Normative for the shared part of each copied file.

| Entry | Provides | Verified reference |
|---|---|---|
| Shared repository resources | Common instructions, Git, editor and Node configuration and the toolchain catalogue | [docs](https://github.com/nuxt-layers-test/development-tools/tree/master/docs) |

## Related artefacts

Informative: the public contracts and designs consulted. Each artefact's own current contract governs its interface.

| Entry | Used for | Verified reference |
|---|---|---|
| authentication contract | Callers | [CONTRACT.md](https://github.com/nuxt-layers/authentication/blob/75841dc56efaf7ef69a4c6f5a39d13191479fb60/CONTRACT.md) |
| authorisation contract | Access decisions and permissions | [CONTRACT.md](https://github.com/nuxt-layers/authorisation/blob/b00309bbdd88ee4d047257455467d37a37fee1e7/CONTRACT.md) |
| clock contract | Time | [CONTRACT.md](https://github.com/nuxt-layers/clock/blob/27b92be27db8e52e0b5e3ba10f269436abef179c/CONTRACT.md) |
| configuration contract | Effective settings | [CONTRACT.md](https://github.com/nuxt-layers/configuration/blob/701a40eb6d62dde377767b0401a6dc972a37fd04/CONTRACT.md) |
| error-normalisation contract | Error catalogue | [CONTRACT.md](https://github.com/nuxt-layers/error-normalisation/blob/088f6c790af89357171481287700b4783a7ac263/CONTRACT.md) |
| rich-text contract | Formatted fields (library) | [CONTRACT.md](https://github.com/nuxt-layers/rich-text/blob/12c3f7e87d3d5f6802143560fe970169dd21a734/CONTRACT.md) |
| media contract | Asset eligibility, reservation and reference verification | [CONTRACT.md](https://github.com/nuxt-layers/media/blob/11d1e8ef036f21d1c4d632d3941947ea35f9ed11/CONTRACT.md) |
| workflow contract | Approval | [CONTRACT.md](https://github.com/nuxt-layers/workflow/blob/aec861a18848a105847bd1ab5c01d930bb131d6b/CONTRACT.md) |
| scheduler contract | Running tasks | [CONTRACT.md](https://github.com/nuxt-layers/scheduler/blob/56041ff93c8694cfb12d4a77ac7c1455ac4fdca8/CONTRACT.md) |
| message-queue contract | Event delivery | [CONTRACT.md](https://github.com/nuxt-layers/message-queue/blob/bff9bd591affbd8b075992694fa36e5f4aa58515/CONTRACT.md) |
| privacy contract | Publication binding and personal data | [CONTRACT.md](https://github.com/nuxt-layers/privacy/blob/0ce521189689d786b5b3c28cfb16cf5b1559ada3/CONTRACT.md) |
| legal-compliance contract | Legal gate | [CONTRACT.md](https://github.com/nuxt-layers/legal-compliance/blob/1b2a7d63c711b25e6e257db60dbed3a0cafcc4f1/CONTRACT.md) |
| audit contract | Audit custody | [CONTRACT.md](https://github.com/nuxt-layers/audit/blob/beff4365b2d54ef0bc622d0b2a86cabf3ad5b7f6/CONTRACT.md) |
| logging contract | Diagnostics | [CONTRACT.md](https://github.com/nuxt-layers/logging/blob/750c370bf5b5061b8e2beac90fb9a871e536acec581fa540697e963224bada31/CONTRACT.md) |
| profile contract | Bylines | [CONTRACT.md](https://github.com/nuxt-layers/profile/blob/83f1f67a6fb41158871849e167f2037651a107a4/CONTRACT.md) |
| reporting contract | Reports | [CONTRACT.md](https://github.com/nuxt-layers/reporting/blob/3058c0c17b4048a2a553ab03222aafa6c95c7c7d/CONTRACT.md) |
| search contract | Discovery source | [CONTRACT.md](https://github.com/nuxt-layers/search/blob/d4dbe3d69e955e2efb544607b62dfbe0c93158a1/CONTRACT.md) |
| localisation contract | Translation source | [CONTRACT.md](https://github.com/nuxt-layers/localisation/blob/2356d71f634b40b66e5d10070d7aeec71f346c47/CONTRACT.md) |
| storage contract | File custody (through Media) | [CONTRACT.md](https://github.com/nuxt-layers/storage/blob/9ca866cc85b4eea2ec3ea986dc648aee8ab299a6/CONTRACT.md) |
| page-builder contract | Consumer | [CONTRACT.md](https://github.com/nuxt-layers/page-builder/blob/bce3f7511b998dc2b4cabdd97f20ea37cbaca9fd/CONTRACT.md) |
| gallery contract | Consumer | [CONTRACT.md](https://github.com/nuxt-layers/gallery/blob/b12252f5b7315e6fdcd7b2d5020143f82d78cbef/CONTRACT.md) |
| help contract | Consumer | [CONTRACT.md](https://github.com/nuxt-layers/help/blob/7ea9d13a9eaf80148c7128039e60200acb34db9e/CONTRACT.md) |
