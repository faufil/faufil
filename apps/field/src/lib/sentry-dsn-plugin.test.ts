// The babel plugin is skipped under Jest's own transform, so this drives it
// directly: it must replace the env read with the resolved DSN as a string literal.
const { transformSync } = require('@babel/core') as {
	transformSync: (src: string, opts: object) => { code?: string } | null
}
const { inlineSentryDsn } = require('../../sentry-dsn') as {
	inlineSentryDsn: (api: { types: unknown }) => unknown
}

const original = process.env.NAVIS_SENTRY_DSN

afterEach(() => {
	if (original === undefined) Reflect.deleteProperty(process.env, 'NAVIS_SENTRY_DSN')
	else process.env.NAVIS_SENTRY_DSN = original
})

function inline(source: string): string {
	const result = transformSync(source, {
		plugins: [inlineSentryDsn],
		babelrc: false,
		configFile: false,
	})
	return result?.code ?? ''
}

describe('inlineSentryDsn', () => {
	it('replaces the env read with the DSN as a string literal', () => {
		process.env.NAVIS_SENTRY_DSN = 'https://key@example.invalid/9'
		expect(inline('const d = process.env.NAVIS_SENTRY_DSN')).toBe(
			'const d = "https://key@example.invalid/9";',
		)
	})

	it('leaves other env reads alone', () => {
		process.env.NAVIS_SENTRY_DSN = 'https://key@example.invalid/9'
		expect(inline('const d = process.env.OTHER')).toBe('const d = process.env.OTHER;')
	})
})
