// Our copy of the IGN vector style « Plan IGN », public and read-only. The two
// files are written by `scripts/refresh-ign-style.mjs` (run by hand, committed): the IGN
// font server lacks the "Noto Sans" stacks our labels use, so the copy points its glyphs at
// OpenFreeMap. Tiles are still fetched from the IGN by the device, never relayed here.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Hono } from 'hono'

export const MAP_STYLE_FILES = ['ign-plan.json', 'ign-plan-offline.json'] as const

// Read once at startup: 175 kB each, served as-is without re-serialising.
const styles = new Map<string, string>(
	MAP_STYLE_FILES.map((file) => [file, readFileSync(join(__dirname, file), 'utf8')]),
)

export const mapStyles = new Hono()

mapStyles.get('/:file', (c) => {
	const body = styles.get(c.req.param('file'))
	if (body === undefined) return c.notFound()
	c.header('Cache-Control', 'public, max-age=86400')
	c.header('Content-Type', 'application/json; charset=utf-8')
	return c.body(body)
})
