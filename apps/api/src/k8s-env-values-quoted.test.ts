import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

// The deploy workflow fills `${…}` in `infra/k8s/*.yaml` with envsubst before
// `kubectl apply`. An unquoted `value: ${GIT_SHA}` becomes `value: 578352909832` for a
// commit whose first twelve characters are digits, which YAML reads as a number, and
// Kubernetes refuses a number as an environment variable value ("patch: Invalid value").
// It happened on 2026-12-26: about one commit in 280. Quoting the variable keeps
// the value a string whatever envsubst puts in it.
const K8S_DIR = join(__dirname, '../../../infra/k8s')

function findUnquotedValueSubstitutions(manifest: string): string[] {
	return manifest
		.split('\n')
		.map((line, index) => ({ line, number: index + 1 }))
		.filter(({ line }) => {
			const match = line.match(/^\s*-?\s*value:\s*(.*?)\s*$/)
			if (!match) return false
			const value = match[1] ?? ''
			if (!value.includes('${')) return false
			return !/^"[^"]*"$/.test(value) && !/^'[^']*'$/.test(value)
		})
		.map(({ line, number }) => `${number}: ${line.trim()}`)
}

describe('findUnquotedValueSubstitutions', () => {
	it('flags an unquoted substitution', () => {
		expect(findUnquotedValueSubstitutions('          value: ${GIT_SHA}')).toEqual([
			'1: value: ${GIT_SHA}',
		])
	})

	it('flags a substitution inside unquoted text', () => {
		expect(findUnquotedValueSubstitutions('  - value: v${GIT_SHA}')).toHaveLength(1)
	})

	it('accepts double or single quotes', () => {
		expect(findUnquotedValueSubstitutions(`value: "\${GIT_SHA}"\nvalue: '\${BUILT_AT}'`)).toEqual(
			[],
		)
	})

	it('ignores a value without substitution and other keys', () => {
		expect(
			findUnquotedValueSubstitutions(
				'value: production\nimage: ${API_IMAGE}\nname: migrate-${GIT_SHA}',
			),
		).toEqual([])
	})
})

describe('infra/k8s/*.yaml', () => {
	const files = readdirSync(K8S_DIR).filter((file) => /\.ya?ml$/.test(file))

	it('finds the manifests', () => {
		expect(files).toContain('api.yaml')
	})

	it.each(files)('%s quotes every ${…} in a value: line', (file) => {
		const offending = findUnquotedValueSubstitutions(readFileSync(join(K8S_DIR, file), 'utf-8'))
		expect(
			offending,
			`infra/k8s/${file}: put quotes around these values. envsubst can turn them into digits only, which YAML reads as a number and Kubernetes refuses for an environment variable.`,
		).toEqual([])
	})
})
