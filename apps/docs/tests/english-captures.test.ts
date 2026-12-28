import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EN_DIR, visiblePages } from '../scripts/heading-ids'

// Une page anglaise montre la capture anglaise quand `img/captures/en/` en a une.

const STATIC = join(__dirname, '..', 'static')

describe('captures du site anglais', () => {
	it('une page anglaise montre la capture anglaise quand elle existe', () => {
		const french = visiblePages()
			.filter((p) => existsSync(join(EN_DIR, p)))
			.flatMap((page) =>
				[...readFileSync(join(EN_DIR, page), 'utf8').matchAll(/\/img\/captures\/fr\/[^\s)"]+/g)]
					.map((m) => m[0])
					.filter((src) => existsSync(join(STATIC, src.replace('/fr/', '/en/'))))
					.map((src) => `${page}: ${src}`),
			)
		expect(french).toEqual([])
	})
})
