// Test helper: every string of a locale tree, with its dotted key.
export function leaves(node: unknown, path: string[] = []): [string, string][] {
	if (typeof node === 'string') return [[path.join('.'), node]]
	if (node === null || typeof node !== 'object') return []
	return Object.entries(node).flatMap(([key, value]) => leaves(value, [...path, key]))
}
