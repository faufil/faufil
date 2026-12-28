import assert from 'node:assert/strict'
import { test } from 'node:test'
import { codegenJobs } from './check-field-android-codegen.mjs'

const APPLIES_PLUGIN = 'if (isNewArchitectureEnabled()) {\n  apply plugin: "com.facebook.react"\n}'

function config(dependencies) {
	return {
		dependencies: Object.fromEntries(
			Object.entries(dependencies).map(([name, android]) => [
				name,
				{ root: `/nm/${name}`, platforms: { android } },
			]),
		),
	}
}

function jobsFor(dependencies, packages, gradle = {}) {
	return codegenJobs(config(dependencies), {
		packageJson: (dir) => packages[dir] ?? {},
		buildGradle: (sourceDir) => gradle[sourceDir] ?? '',
	})
}

test('a library with codegenConfig runs codegen on its jsSrcsDir', () => {
	const jobs = jobsFor(
		{ fs: { sourceDir: '/nm/fs/android' } },
		{
			'/nm/fs': {
				codegenConfig: {
					name: 'ReactNativeFsSpec',
					jsSrcsDir: 'src',
					android: { javaPackageName: 'com.drpogodin.reactnativefs' },
				},
			},
		},
		{ '/nm/fs/android': APPLIES_PLUGIN },
	)
	assert.deepEqual(jobs, [
		{
			name: 'fs',
			jsRootDir: '/nm/fs/src',
			libraryName: 'ReactNativeFsSpec',
			javaPackageName: 'com.drpogodin.reactnativefs',
		},
	])
})

test('without codegenConfig, codegen reads the folder above android/, with the default names', () => {
	const jobs = jobsFor(
		{ 'react-native-compass-heading': { sourceDir: '/nm/compass/android' } },
		{},
		{ '/nm/compass/android': APPLIES_PLUGIN },
	)
	assert.deepEqual(jobs, [
		{
			name: 'react-native-compass-heading',
			jsRootDir: '/nm/compass',
			libraryName: 'ReactNativeCompassHeadingSpec',
			javaPackageName: 'com.facebook.fbreact.specs',
		},
	])
})

test('a library that does not apply the React Native plugin is skipped, even with codegenConfig', () => {
	const jobs = jobsFor(
		{ lib: { sourceDir: '/nm/lib/android' } },
		{ '/nm/lib': { codegenConfig: { name: 'LibSpec' } } },
		{
			'/nm/lib/android':
				'// apply plugin: "com.facebook.react"\napply plugin: "com.android.library"',
		},
	)
	assert.deepEqual(jobs, [])
})

test('a Kotlin build script that applies the plugin counts too', () => {
	const jobs = jobsFor(
		{ 'react-native-worklets': { sourceDir: '/nm/worklets/android' } },
		{ '/nm/worklets': { codegenConfig: { name: 'rnworklets', jsSrcsDir: 'src/specs' } } },
		{
			'/nm/worklets/android':
				'if (isNewArchitectureEnabled()) {\n    apply(plugin = "com.facebook.react")\n}',
		},
	)
	assert.deepEqual(
		jobs.map((job) => job.jsRootDir),
		['/nm/worklets/src/specs'],
	)
})

test('a library that ships its generated code is skipped, as Gradle does', () => {
	const jobs = jobsFor(
		{ lib: { sourceDir: '/nm/lib/android' } },
		{ '/nm/lib': { codegenConfig: { name: 'LibSpec', includesGeneratedCode: true } } },
		{ '/nm/lib/android': APPLIES_PLUGIN },
	)
	assert.deepEqual(jobs, [])
})

test('an iOS-only dependency is skipped', () => {
	assert.deepEqual(jobsFor({ ios: null }, {}), [])
})
