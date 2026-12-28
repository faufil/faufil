// Link previews: what WhatsApp, Slack and the others read from the HTML,
// without running any JavaScript.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const root = join(import.meta.dirname, '..')
const read = (path) => readFileSync(join(root, path), 'utf8')

const titleOf = (html) => html.match(/<title>([^<]*)<\/title>/)?.[1]
const metaOf = (html, key) =>
	html.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`))?.[1]

function assertPreview(html, page) {
	const title = titleOf(html)
	assert.ok(title, `${page}: <title>`)
	assert.equal(metaOf(html, 'og:title'), title, `${page}: og:title`)
	const text = metaOf(html, 'description')
	assert.ok(text, `${page}: description`)
	assert.equal(metaOf(html, 'og:description'), text, `${page}: og:description`)
	for (const key of ['og:type', 'og:site_name', 'og:locale', 'og:image:alt']) {
		assert.ok(metaOf(html, key), `${page}: ${key}`)
	}
	assert.ok(metaOf(html, 'og:image'), `${page}: og:image`)
	assert.equal(metaOf(html, 'og:image:width'), '1200', `${page}: og:image:width`)
	assert.equal(metaOf(html, 'og:image:height'), '630', `${page}: og:image:height`)
	assert.equal(metaOf(html, 'twitter:card'), 'summary_large_image', `${page}: twitter:card`)
	// An address can carry an id or a token.
	assert.equal(metaOf(html, 'og:url'), undefined, `${page}: no og:url`)
}

const universalLinkPages = readdirSync(join(root, 'universal-link')).filter((f) =>
	f.endsWith('.html'),
)

test('every universal-link page has a title, a text and a full image address', () => {
	assert.ok(universalLinkPages.length >= 3)
	for (const page of universalLinkPages) {
		const html = read(`universal-link/${page}`)
		assertPreview(html, page)
		assert.match(metaOf(html, 'og:image'), /^https:\/\//, `${page}: full image address`)
	}
})

test('the App Coordination page has the default preview, and its image exists', () => {
	const html = read('apps/command/index.html')
	assertPreview(html, 'apps/command/index.html')
	const image = metaOf(html, 'og:image')
	assert.ok(existsSync(join(root, 'apps/command/public', image)), `${image} in public/`)
})

test('every string nginx rewrites is in index.html, so nothing stays at its default by mistake', () => {
	const html = read('apps/command/index.html')
	const conf = read('apps/command/nginx.conf')
	const searched = [...conf.matchAll(/^\s*sub_filter '([^']+)' '[^']+';$/gm)].map((m) => m[1])
	assert.equal(searched.length, 5)
	for (const s of searched) {
		assert.equal(html.split(s).length - 1, 1, `exactly once in index.html: ${s}`)
	}
})

test('the nginx defaults are the texts written in index.html', () => {
	const html = read('apps/command/index.html')
	const conf = read('apps/command/nginx.conf')
	const defaultOf = (name) =>
		conf.match(new RegExp(`map \\$request_uri \\$${name} \\{\\n\\tdefault "([^"]+)";`))?.[1]
	assert.equal(defaultOf('preview_title'), titleOf(html))
	assert.equal(defaultOf('preview_text'), metaOf(html, 'description'))
})
