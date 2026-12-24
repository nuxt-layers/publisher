import { z } from 'zod'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { PublisherActionRequestInput, PublisherDocument, PublisherSubject, PublisherTypeDeclarationInput } from '../shared/contracts'
import { buildPublisherRegistry, definePublisherDocumentType, publisherStructuredSchema } from '../shared/contracts'
import { providePublisherDocumentTypes } from '../server/internal/composition'
import {
  createPublisherDocument,
  getPublisherDocument,
  runPublisherMaintenance,
  transitionPublisherDocument,
} from '../server/utils/publisher-server'
import { hasDatabase, requireDatabaseInCi } from './support/database'
import { Harness } from './support/publisher'
import { id, person, World, SITE } from './support/world'

requireDatabaseInCi()

const limits = { maxBytes: 2000, maxDepth: 6, maxNodes: 40 }

/** A recursive tree with named properties: what a record-free strict object cannot describe. */
interface Node { props: Record<string, unknown>, children: Node[] }
const node: z.ZodType<Node> = z.lazy(() => z.strictObject({ props: z.record(z.string(), z.string()), children: z.array(node) }))

function typeOf(fields: z.ZodObject, extra: Partial<PublisherTypeDeclarationInput> = {}): PublisherTypeDeclarationInput {
  return definePublisherDocumentType({
    type: 'outline',
    label: { one: 'Outline', many: 'Outlines' },
    fields,
    address: { kind: 'none' },
    lifecycle: { approval: false, scheduling: true },
    ...extra,
  })
}

const tree = (schema: z.ZodType = node) => z.strictObject({ tree: publisherStructuredSchema({ ...limits, schema }) })
const leaf = (props: Record<string, unknown> = {}) => ({ props, children: [] })

describe('structured values', () => {
  const fields = tree()
  const problems = (value: unknown) => {
    const parsed = fields.safeParse({ tree: value })
    return parsed.success ? [] : parsed.error.issues.map(issue => issue.message)
  }

  it('registers a tree with records and recursion, described by its limits alone', () => {
    const registry = buildPublisherRegistry([typeOf(fields)])
    expect((registry.get('outline')!.jsonSchema.properties as Record<string, unknown>).tree).toEqual({ 'x-publisher-structured': limits })
  })

  it('registers it when optional, nullable or in a bounded array', () => {
    const value = publisherStructuredSchema({ ...limits, schema: node })
    expect(() => buildPublisherRegistry([typeOf(z.strictObject({ a: value.optional(), b: value.nullable(), c: z.array(value).max(2) }))])).not.toThrow()
  })

  it('refuses every other untyped field at start-up', () => {
    for (const field of [z.unknown(), z.any(), z.array(z.unknown()).max(2), z.custom(() => true)]) {
      expect(() => buildPublisherRegistry([typeOf(z.strictObject({ field }))])).toThrow(/untyped/)
    }
  })

  it('refuses limits outside their ceilings', () => {
    for (const wrong of [{ maxBytes: 0 }, { maxBytes: 1_048_577 }, { maxDepth: 65 }, { maxNodes: 100_001 }, { maxNodes: 1.5 }]) {
      expect(() => publisherStructuredSchema({ ...limits, ...wrong, schema: node })).toThrow(TypeError)
    }
  })

  it('accepts a value its schema accepts, and keeps it as given', () => {
    const value = { props: { heading: 'Hello' }, children: [leaf()] }
    expect(fields.parse({ tree: value }).tree).toEqual(value)
    const loose = tree(z.object({ a: z.string().default('b') }))
    expect(loose.parse({ tree: { extra: 1 } }).tree).toEqual({ extra: 1 })
  })

  it('checks the limits before the schema', () => {
    let calls = 0
    const counted = tree(z.custom(() => ++calls > 0))
    const deep = [[[[[[[1]]]]]]]
    for (const value of ['x'.repeat(2001), deep, Array.from({ length: 40 }, () => 1)]) expect(counted.safeParse({ tree: value }).success).toBe(false)
    expect(calls).toBe(0)
    expect(problems('x'.repeat(2001))).toEqual(['structured-too-large'])
    expect(problems('é'.repeat(1000))).toEqual(['structured-too-large'])
    expect(problems(deep)).toEqual(['structured-too-deep'])
    expect(problems(Array.from({ length: 40 }, () => 1))).toEqual(['structured-too-many-nodes'])
  })

  it('refuses anything but JSON data', () => {
    const cycle: unknown[] = []
    cycle.push(cycle)
    const accessor = Object.defineProperty({}, 'a', { enumerable: true, get: () => 1 })
    for (const value of [undefined, Number.NaN, Infinity, 1n, () => 1, new Date(), new Map(), [undefined], new Array(1), accessor, cycle,
      JSON.parse('{"__proto__":1}'), { constructor: 1 }, { prototype: 1 }]) {
      expect(problems(value)).toEqual(['structured-not-json'])
    }
  })
})

describe.skipIf(!hasDatabase)('content admission on every path (PostgreSQL)', () => {
  let harness: Harness
  let world: World
  const alice = id()
  let editor: PublisherSubject

  const lax = z.strictObject({ word: z.string().max(20) })
  const strict = z.strictObject({ word: z.string().max(20).refine(word => word !== 'old', 'word-retired') })
  const broken = z.strictObject({ word: z.string().max(20).refine(() => { throw new Error('secret detail') }) })
  const outline = (word: string) => ({ locale: 'en-GB', title: word, fields: { word } })
  const use = (fields: z.ZodObject, approval = false) => providePublisherDocumentTypes([typeOf(fields, { lifecycle: { approval, scheduling: true } })])
  const act = (document: PublisherDocument, request: PublisherActionRequestInput) =>
    transitionPublisherDocument({ siteId: SITE, subject: editor, correlationId: id(), documentId: document.id, request })
  const create = (word: string) => createPublisherDocument({ siteId: SITE, subject: editor, correlationId: id(), type: 'outline', content: outline(word) as never })
  const read = (document: PublisherDocument) => getPublisherDocument({ siteId: SITE, subject: editor, documentId: document.id })
  const later = () => new Date(world.time.getTime() + 60_000)

  beforeAll(async () => {
    harness = await Harness.open()
  })

  afterAll(async () => {
    await harness?.close()
  })

  beforeEach(async () => {
    world = await harness.reset([typeOf(lax)])
    world.grantAll(alice, 'outline')
    editor = person(alice, world.time)
  })

  it('refuses to publish or schedule a version the schema no longer accepts', async () => {
    const document = await create('old')
    use(strict)
    for (const publishAt of [null, later().toISOString()]) {
      await expect(act(document, { action: 'publish', expectedVersion: 1, publishAt })).rejects.toMatchObject({ code: 'validation-failed', reason: 'word-retired' })
    }
    expect(await read(document)).toMatchObject({ status: 'draft', publishedVersion: null })
  })

  it('asks for no approval of a version the schema refuses', async () => {
    const document = await create('old')
    use(strict, true)
    await expect(act(document, { action: 'submit', expectedVersion: 1 })).rejects.toMatchObject({ code: 'validation-failed' })
    expect(world.approvals.size).toBe(0)
  })

  it('leaves a refused scheduled document waiting and publishes the others', async () => {
    const [refused, accepted] = [await create('old'), await create('new')]
    for (const document of [refused, accepted]) await act(document, { action: 'publish', expectedVersion: 1, publishAt: later().toISOString() })
    use(strict)
    world.time = later()
    expect(await runPublisherMaintenance()).toMatchObject({ published: 1 })
    expect(await read(refused)).toMatchObject({ status: 'scheduled', publishedVersion: null })
    expect(await read(accepted)).toMatchObject({ status: 'published' })
  })

  it('answers unavailable, changing nothing, when the schema itself fails', async () => {
    const document = await create('old')
    await act(document, { action: 'publish', expectedVersion: 1, publishAt: later().toISOString() })
    use(broken)
    await expect(create('new')).rejects.toMatchObject({ code: 'unavailable', reason: 'schema-failed' })
    world.time = later()
    expect(await runPublisherMaintenance()).toMatchObject({ published: 0 })
    expect(await read(document)).toMatchObject({ status: 'scheduled' })
  })
})
