import { existsSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { directiveFromMarkdown } from 'mdast-util-directive'
import { fromMarkdown } from 'mdast-util-from-markdown'
import { directive } from 'micromark-extension-directive'
import { describe, expect, it } from 'vitest'
import { EN_DIR, FR_DIR, visiblePages } from '../scripts/heading-ids'
import { transformGestures } from '../src/remark/gestures'
import type { MdNode } from '../src/remark/mdast'
import { isGesturePage } from './gesture-pages'

// Les vraies pages, françaises et anglaises, lues comme le fait la construction du site :
// un geste sans icône ne se voit qu'au `build`, qu'aucune PR ne lance.
describe('pages par gestes, construction', () => {
	const parse = (source: string) =>
		fromMarkdown(source.replace(/^---\n[\s\S]*?\n---\n?/, ''), {
			extensions: [directive()],
			mdastExtensions: [directiveFromMarkdown()],
		}) as unknown as MdNode

	const files = visiblePages()
		.flatMap((page) => [join(FR_DIR, page), join(EN_DIR, page)])
		.filter((path) => existsSync(path))
		.map((path) => ({ path, source: readFileSync(path, 'utf8') }))
		.filter(({ source }) => isGesturePage(source))

	it('trouve des pages par gestes dans les deux langues', () => {
		expect(files.some(({ path }) => path.startsWith(EN_DIR))).toBe(true)
		expect(files.some(({ path }) => !path.startsWith(EN_DIR))).toBe(true)
	})

	it.each(files.map(({ path, source }) => [relative(join(FR_DIR, '..'), path), source]))(
		'%s passe dans transformGestures',
		(path, source) => {
			expect(() => transformGestures(parse(source), path)).not.toThrow()
		},
	)
})
