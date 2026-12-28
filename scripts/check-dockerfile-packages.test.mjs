import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
	DOCKERFILES,
	checkDockerfile,
	closure,
	parseDockerfile,
	readWorkspace,
} from './check-dockerfile-packages.mjs'

const workspace = {
	'@faufil/api': { dir: 'apps/api', deps: ['@faufil/shared'] },
	'@faufil/shared': { dir: 'packages/shared', deps: ['@faufil/domain'] },
	'@faufil/domain': { dir: 'packages/domain', deps: [] },
	'@faufil/field': { dir: 'apps/field', deps: ['@faufil/domain'] },
}

const complete = `FROM node:24-slim
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches patches
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
COPY packages/domain/package.json packages/domain/
RUN pnpm install --frozen-lockfile --filter "@faufil/api..."
COPY apps/api apps/api
COPY packages/shared packages/shared
COPY packages/domain packages/domain
`

test('follows workspace dependencies transitively', () => {
	assert.deepEqual([...closure(workspace, '@faufil/api')].sort(), [
		'@faufil/api',
		'@faufil/domain',
		'@faufil/shared',
	])
})

test('splits COPY sources at the install line and reads its filter', () => {
	const { filter, before, after } = parseDockerfile(complete)
	assert.equal(filter, '@faufil/api')
	assert.ok(before.has('packages/domain/package.json'))
	assert.ok(before.has('pnpm-lock.yaml'))
	assert.ok(after.has('packages/domain'))
	assert.ok(!after.has('packages/domain/package.json'))
})

test('a complete Dockerfile passes', () => {
	assert.deepEqual(checkDockerfile('Dockerfile', complete, workspace), [])
})

test('a transitive package missing from both halves is reported twice', () => {
	const text = complete
		.split('\n')
		.filter((l) => !l.includes('packages/domain'))
		.join('\n')
	assert.deepEqual(checkDockerfile('Dockerfile', text, workspace), [
		'Dockerfile: copy packages/domain/package.json before pnpm install (@faufil/api needs @faufil/domain)',
		'Dockerfile: copy packages/domain after pnpm install (@faufil/api needs @faufil/domain)',
	])
})

test('a code copy before the install does not count as the code copy', () => {
	const text = complete
		.replace('COPY apps/api apps/api\n', '')
		.replace('FROM node:24-slim\n', 'FROM node:24-slim\nCOPY apps/api apps/api\n')
	assert.deepEqual(checkDockerfile('Dockerfile', text, workspace), [
		'Dockerfile: copy apps/api after pnpm install (@faufil/api needs @faufil/api)',
	])
})

test('an install without a filter, or without the lockfile, fails', () => {
	assert.match(
		checkDockerfile('Dockerfile', complete.replace(' --filter "@faufil/api..."', ''), workspace)[0],
		/no `RUN pnpm install/,
	)
	assert.deepEqual(
		checkDockerfile('Dockerfile', complete.replace(' pnpm-lock.yaml', ''), workspace),
		['Dockerfile: copy pnpm-lock.yaml before pnpm install'],
	)
})

test('the repository Dockerfiles pass', () => {
	const real = readWorkspace()
	for (const file of DOCKERFILES) {
		assert.deepEqual(
			checkDockerfile(file, readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), real),
			[],
		)
	}
})
