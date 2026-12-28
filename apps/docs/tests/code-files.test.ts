import { describe, expect, it } from 'vitest'
import { transformCodeFiles } from '../src/remark/code-files'
import type { MdNode } from '../src/remark/mdast'

// L'exemple de la rubrique Développeurs vient du fichier que la CI lance.

const code = (meta: string | null, value = ''): MdNode & { meta?: string | null } => ({
	type: 'code',
	meta,
	value,
})
const files: Record<string, string> = { 'examples/a/run.mjs': 'console.log(1)\n' }
const read = (path: string) => {
	const text = files[path]
	if (text === undefined) throw new Error(`introuvable : ${path}`)
	return text
}

describe('bloc de code tiré d’un fichier', () => {
	it('reçoit le contenu du fichier, et son nom en titre', () => {
		const block = code('file=examples/a/run.mjs')
		transformCodeFiles(
			{ type: 'root', children: [{ type: 'listItem', children: [block] }] },
			'p.md',
			read,
		)
		expect(block.value).toBe('console.log(1)')
		expect(block.meta).toBe('title="run.mjs"')
	})

	it('refuse un bloc qui a déjà du texte, ou un fichier absent', () => {
		const copy = { type: 'root', children: [code('file=examples/a/run.mjs', 'console.log(2)')] }
		expect(() => transformCodeFiles(copy, 'p.md', read)).toThrow(/doit rester vide/)
		const missing = { type: 'root', children: [code('file=examples/b.mjs')] }
		expect(() => transformCodeFiles(missing, 'p.md', read)).toThrow(/introuvable/)
	})

	it('lit le vrai fichier de l’exemple', () => {
		const block = code('file=examples/api-client/list-operations.mjs')
		transformCodeFiles({ type: 'root', children: [block] }, 'p.md')
		expect(block.value).toContain("fetch(new URL('/v1/operations', api)")
	})

	it('laisse les autres blocs', () => {
		const block = code('title="x"', 'GET /v1/me')
		transformCodeFiles({ type: 'root', children: [block] }, 'p.md', read)
		expect(block.value).toBe('GET /v1/me')
	})
})
