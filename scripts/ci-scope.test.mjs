import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { changedPaths, fieldDependenciesChanged, scopeOf } from './ci-scope.mjs'

const SERVER = ['@faufil/shared', '@faufil/api', '@faufil/db']
const ALL = [
	...SERVER,
	'@faufil/command',
	'@faufil/field',
	'@faufil/domain',
	'@faufil/i18n',
	'@faufil/realtime',
	'@faufil/design-tokens',
	'@faufil/docs',
]

test('an App PC change skips the server suites, the App Terrain and the Android bundle', () => {
	assert.deepEqual(scopeOf(['apps/command/src/a.tsx', 'docs/adr/0001-a.md']), {
		server: false,
		mobile: false,
		backups: false,
		skipped: [...SERVER, '@faufil/field'],
	})
})

test('an App PC change keeps @faufil/design-tokens, whose sync test reads its CSS', () => {
	assert.ok(!scopeOf(['apps/command/src/index.css']).skipped.includes('@faufil/design-tokens'))
})

test('an App Terrain change skips the App PC and keeps the Android bundle', () => {
	assert.deepEqual(scopeOf(['apps/field/src/a.tsx']), {
		server: false,
		mobile: true,
		backups: false,
		skipped: [...SERVER, '@faufil/command'],
	})
})

test('a design tokens change keeps both apps and the Android bundle', () => {
	assert.deepEqual(scopeOf(['packages/design-tokens/src/a.ts']), {
		server: false,
		mobile: true,
		backups: false,
		skipped: SERVER,
	})
})

test('a locale change keeps both apps, whose tests read the locale files', () => {
	assert.deepEqual(scopeOf(['packages/i18n/src/locales/fr.json']), {
		server: false,
		mobile: false,
		backups: false,
		skipped: SERVER,
	})
})

test('an App Terrain change with a locale file keeps both apps', () => {
	const scope = scopeOf(['apps/field/src/a.tsx', 'packages/i18n/src/locales/fr.json'])
	assert.deepEqual(scope.skipped, SERVER)
	assert.equal(scope.mobile, true)
})

test('a change to both apps keeps both apps', () => {
	const scope = scopeOf(['apps/field/src/a.tsx', 'apps/command/src/a.tsx'])
	assert.deepEqual(scope.skipped, SERVER)
	assert.equal(scope.mobile, true)
})

test('a scripts change skips every package suite and the Android bundle', () => {
	assert.deepEqual(scopeOf(['scripts/check-file-size.mjs', 'scripts/setup.test.mjs']), {
		server: false,
		mobile: false,
		backups: false,
		skipped: ALL,
	})
})

test('a scripts change with an app keeps that app', () => {
	assert.deepEqual(scopeOf(['scripts/a.mjs', 'apps/field/src/a.tsx']).skipped, [
		...SERVER,
		'@faufil/command',
	])
})

test('a change to ci-scope or its test runs everything', () => {
	for (const path of ['scripts/ci-scope.mjs', 'scripts/ci-scope.test.mjs']) {
		assert.deepEqual(scopeOf([path]), { server: true, mobile: true, backups: false, skipped: [] })
	}
})

test('a documentation change runs only the apps/docs suite', () => {
	const scope = scopeOf(['apps/docs/docs/a.md', 'CONTEXT.md', 'docs/design-refs/1-a/a.png'])
	assert.equal(scope.server, false)
	assert.equal(scope.mobile, false)
	assert.deepEqual(
		scope.skipped,
		ALL.filter((name) => name !== '@faufil/docs'),
	)
})

test('the backup sorting test runs only for infra/supervision and ci.yml', () => {
	assert.equal(scopeOf(['infra/supervision/trier-sauvegardes.sh']).backups, true)
	assert.equal(scopeOf(['.github/workflows/ci.yml']).backups, true)
	assert.equal(scopeOf(['infra/k8s/api.yaml']).backups, false)
	assert.equal(scopeOf(['.github/workflows/android.yml']).backups, false)
})

test('anything the rules do not name runs everything', () => {
	for (const path of [
		'packages/shared/src/a.ts',
		'packages/domain/src/a.ts',
		'packages/i18n/src/index.ts',
		'packages/db/migrations/0001.sql',
		'apps/api/src/a.ts',
		'infra/k8s/api.yaml',
		'infra/supervision/trier-sauvegardes.sh',
		'pnpm-lock.yaml',
		'.github/workflows/ci.yml',
		'.github/workflows/android.yml',
		'a-new-folder/a.ts',
	]) {
		assert.deepEqual(
			scopeOf(['apps/command/src/a.tsx', path]),
			{
				server: true,
				mobile: true,
				backups: path.startsWith('infra/supervision/') || path === '.github/workflows/ci.yml',
				skipped: [],
			},
			path,
		)
	}
})

test('an empty list (push to main, no diff) runs everything', () => {
	assert.deepEqual(scopeOf([]), { server: true, mobile: true, backups: true, skipped: [] })
})

// A throwaway repository: a commit with `files`, then a commit made by `change(git, dir)`.
function repoWith(files, change) {
	const dir = mkdtempSync(join(tmpdir(), 'ci-scope-'))
	const git = (...args) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' })
	git('init', '-q')
	git('config', 'user.email', 'ci@example.invalid')
	git('config', 'user.name', 'ci')
	for (const path of files) {
		mkdirSync(join(dir, dirname(path)), { recursive: true })
		writeFileSync(join(dir, path), `${path}\n`)
	}
	git('add', '-A')
	git('commit', '-q', '-m', 'base')
	change(git, dir)
	git('commit', '-q', '-m', 'change')
	return dir
}

test('a file moved from one app to the other counts both paths', () => {
	const dir = repoWith(['apps/field/src/a.ts'], (git, root) => {
		mkdirSync(join(root, 'apps/command/src'), { recursive: true })
		git('mv', 'apps/field/src/a.ts', 'apps/command/src/a.ts')
	})
	try {
		const paths = changedPaths(dir)
		assert.deepEqual(paths.sort(), ['apps/command/src/a.ts', 'apps/field/src/a.ts'])
		assert.deepEqual(scopeOf(paths).skipped, SERVER)
	} finally {
		rmSync(dir, { recursive: true, force: true })
	}
})

test('a deleted file counts like a changed one', () => {
	const dir = repoWith(['apps/field/src/a.ts', 'scripts/a.mjs'], (git) => {
		git('rm', '-q', 'apps/field/src/a.ts')
	})
	try {
		const paths = changedPaths(dir)
		assert.deepEqual(paths, ['apps/field/src/a.ts'])
		assert.equal(scopeOf(paths).mobile, true)
	} finally {
		rmSync(dir, { recursive: true, force: true })
	}
})

const LOCK = (fieldFs, commandReact = '19.2.0') => `lockfileVersion: '9.0'

importers:

  apps/command:
    dependencies:
      react:
        specifier: 19.2.0
        version: ${commandReact}

  apps/field:
    dependencies:
      '@dr.pogodin/react-native-fs':
        specifier: ${fieldFs}
        version: ${fieldFs}

  packages/db:
    dependencies: {}

packages:

  '@dr.pogodin/react-native-fs@${fieldFs}':
    resolution: {integrity: sha512-x}
`

const lockfiles = (base, head) => (rev) => (rev === 'HEAD^1' ? base : head)

test('a change to apps/field/package.json runs the Android codegen', () => {
	assert.equal(fieldDependenciesChanged(['apps/field/package.json'], lockfiles('', '')), true)
})

test('a change to apps/field/react-native.config.js runs the Android codegen', () => {
	assert.equal(
		fieldDependenciesChanged(['apps/field/react-native.config.js'], lockfiles('', '')),
		true,
	)
})

test('a lockfile change in the apps/field importer runs the Android codegen', () => {
	const read = lockfiles(LOCK('2.40.4'), LOCK('2.41.0'))
	assert.equal(fieldDependenciesChanged(['pnpm-lock.yaml'], read), true)
})

test('a lockfile change outside the apps/field importer skips the Android codegen', () => {
	const read = lockfiles(LOCK('2.40.4', '19.2.0'), LOCK('2.40.4', '19.2.1'))
	assert.equal(fieldDependenciesChanged(['pnpm-lock.yaml'], read), false)
})

test('a change elsewhere in apps/field skips the Android codegen', () => {
	assert.equal(
		fieldDependenciesChanged(
			['apps/field/src/a.tsx', 'apps/field/android/app/build.gradle'],
			() => {
				throw new Error('the lockfile is not read')
			},
		),
		false,
	)
})

test('an empty list (push to main, no diff) runs the Android codegen', () => {
	assert.equal(fieldDependenciesChanged([], lockfiles('', '')), true)
})
