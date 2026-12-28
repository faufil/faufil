// The unfiltered catalogue: path, kind and one line, no JSON Schema. With every
// schema it ran to ~232 000 characters, more than most models take in one answer.
import type { CatalogEntry } from './seam'

type ObjectSchema = { type?: unknown; properties?: Record<string, unknown>; required?: unknown }

// "Input: operationId, name, teamId?" from the input's JSON Schema; `?` marks an optional field.
function inputLine(schema: unknown): string {
	const { type, properties, required } = (schema ?? {}) as ObjectSchema
	if (type !== 'object' || !properties)
		return typeof type === 'string' ? `Input: ${type}` : 'No input'
	const mandatory = new Set(Array.isArray(required) ? required : [])
	const fields = Object.keys(properties).map((key) => (mandatory.has(key) ? key : `${key}?`))
	return fields.length > 0 ? `Input: ${fields.join(', ')}` : 'No input'
}

// "asset.create (mutation) Input: operationId, name, teamId?" — one string per procedure:
// as objects, pretty-printed, the same catalogue ran past 30 000 characters.
export function catalogLine(entry: CatalogEntry): string {
	const description = entry.description?.split('\n')[0]?.trim()
	return `${entry.path} (${entry.type}) ${description || inputLine(entry.inputSchema)}`
}
