import { z } from 'zod'
import { canonicalJson } from './values'

/**
 * Bounded JSON trees in a type's fields (docs/contracts.md §3.1): what a
 * record-free strict object cannot describe, held to limits of its own.
 */

/** The most any structured value may be given. */
export const PUBLISHER_STRUCTURED_CEILINGS = { maxBytes: 1_048_576, maxDepth: 64, maxNodes: 100_000 } as const

/** The key that describes a structured value in a type's JSON Schema. */
export const PUBLISHER_STRUCTURED_KEYWORD = 'x-publisher-structured'

export interface PublisherStructuredLimits {
  /** Canonical JSON size in UTF-8 bytes. */
  maxBytes: number
  /** Nesting of objects and arrays, the value being 1. */
  maxDepth: number
  /** Every value and container, counted once each. */
  maxNodes: number
}

/** The limits of each schema made here, by its definition, which optional and nullable wrappers keep. */
const declared = new WeakMap<object, PublisherStructuredLimits>()

/** The limits of a schema made by `publisherStructuredSchema`, or `undefined` for any other. */
export function structuredLimits(schema: z.core.$ZodType): PublisherStructuredLimits | undefined {
  return declared.get(schema._zod.def)
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

type Problem = 'structured-not-json' | 'structured-too-large' | 'structured-too-deep' | 'structured-too-many-nodes'

/** Walks no further than the limits allow, so a cycle ends at `maxDepth`. */
function problemWith(value: unknown, limits: PublisherStructuredLimits): Problem | null {
  let nodes = 0
  let characters = 0
  const open = new Set<object>()

  function walk(item: unknown, depth: number): Problem | null {
    if (++nodes > limits.maxNodes) return 'structured-too-many-nodes'
    if (item === null || typeof item === 'boolean') return null
    if (typeof item === 'number') return Number.isFinite(item) ? null : 'structured-not-json'
    if (typeof item === 'string') {
      characters += item.length
      return characters > limits.maxBytes ? 'structured-too-large' : null
    }
    if (typeof item !== 'object' || open.has(item)) return 'structured-not-json'
    if (depth > limits.maxDepth) return 'structured-too-deep'
    const array = Array.isArray(item)
    const prototype = Object.getPrototypeOf(item)
    if (!array && prototype !== Object.prototype && prototype !== null) return 'structured-not-json'
    const keys = Reflect.ownKeys(item).filter(key => !(array && key === 'length'))
    // A sparse array, or one with extra properties, is not JSON.
    if (array && (keys.length !== item.length || keys.some((key, index) => key !== String(index)))) return 'structured-not-json'
    open.add(item)
    for (const key of keys) {
      const property = Object.getOwnPropertyDescriptor(item, key)!
      if (typeof key !== 'string' || FORBIDDEN_KEYS.has(key) || !property.enumerable || !('value' in property)) return 'structured-not-json'
      if (!array) characters += key.length
      const problem = walk(property.value, depth + 1)
      if (problem) return problem
    }
    open.delete(item)
    return null
  }

  return walk(value, 1) ?? (new TextEncoder().encode(canonicalJson(value)).length > limits.maxBytes ? 'structured-too-large' : null)
}

/**
 * A field holding a JSON tree with record maps or recursion. The limits are
 * checked first, then the host's synchronous `schema`; the value is stored as
 * given, so the schema's defaults and stripping change nothing. Chain no
 * checks on the result: put them in `schema`.
 */
export function publisherStructuredSchema(options: PublisherStructuredLimits & { schema: z.ZodType }) {
  const { schema, ...limits } = options
  for (const name of ['maxBytes', 'maxDepth', 'maxNodes'] as const) {
    const limit = limits[name]
    if (!Number.isInteger(limit) || limit < 1 || limit > PUBLISHER_STRUCTURED_CEILINGS[name]) throw new TypeError(`publisherStructuredSchema expects ${name} from 1 to ${PUBLISHER_STRUCTURED_CEILINGS[name]}.`)
  }
  const value = z.unknown().superRefine((item, context) => {
    const problem = problemWith(item, limits)
    if (problem) {
      context.addIssue({ code: 'custom', message: problem })
      return
    }
    const parsed = schema.safeParse(item)
    if (!parsed.success) for (const issue of parsed.error.issues) context.addIssue({ code: 'custom', message: issue.message, path: issue.path })
  })
  declared.set(value._zod.def, Object.freeze({ maxBytes: limits.maxBytes, maxDepth: limits.maxDepth, maxNodes: limits.maxNodes }))
  return value
}
