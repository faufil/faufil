#!/usr/bin/env node
// Android codegen of the App Terrain's native libraries, without Gradle.
//
// The full Gradle build only runs before a store upload (fastlane `release_stores`), or by
// hand (android.yml). A native library whose spec the React Native codegen cannot read
// therefore passed review and broke the release build (`react-native-fs` 2.41.0, `ArrayBuffer` unknown to the
// 0.86 codegen). This script runs the same two Node commands as the Gradle tasks
// `generateCodegenSchemaFromJavaScript` and `generateCodegenArtifactsFromSchema`, on the
// same libraries (those autolinking adds to the Android build), with the same rules as
// @react-native/gradle-plugin 0.86 (ReactPlugin.kt). It needs neither Java nor the SDK.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const FIELD = join(dirname(fileURLToPath(import.meta.url)), '..', 'apps', 'field')
// Defaults of ReactExtension.kt when the library's package.json does not set them.
const DEFAULT_JAVA_PACKAGE = 'com.facebook.fbreact.specs'
// Groovy `apply plugin: "…"`, Kotlin `apply(plugin = "…")`, or `id("…")` in a plugins block.
const APPLIES_PLUGIN =
	/apply\s*\(?\s*plugin\s*[:=]\s*["']com\.facebook\.react["']|\bid\s*\(?\s*["']com\.facebook\.react["']/
const COMMENTS = /\/\*[\s\S]*?\*\/|\/\/.*$/gm

// projectPathToLibraryName (PathUtils.kt), applied to the Gradle project autolinking
// creates for the package: `@dr.pogodin/react-native-fs` becomes `:dr.pogodin_react-native-fs`.
function defaultLibraryName(packageName) {
	const projectPath = packageName.replace(/^@/, '').replace('/', '_')
	const tokens = projectPath.split(/[:\-_.]/).filter(Boolean)
	return `${tokens.map((t) => t[0].toUpperCase() + t.slice(1)).join('')}Spec`
}

/**
 * The codegen runs Gradle would make for the App Terrain, from `react-native config`.
 * Gradle runs it for each library project that applies the React Native plugin, unless
 * the library ships its generated code. It reads the package.json of the folder above
 * the Gradle project, and `jsSrcsDir` narrows the folder it parses.
 */
export function codegenJobs(config, read) {
	return Object.entries(config.dependencies).flatMap(([name, dependency]) => {
		const android = dependency.platforms?.android
		if (!android) return []
		const gradle = read.buildGradle(android.sourceDir).replace(COMMENTS, '')
		if (!APPLIES_PLUGIN.test(gradle)) return []
		const packageDir = dirname(android.sourceDir)
		const codegen = read.packageJson(packageDir).codegenConfig
		if (codegen?.includesGeneratedCode) return []
		return [
			{
				name,
				jsRootDir: codegen?.jsSrcsDir ? join(packageDir, codegen.jsSrcsDir) : packageDir,
				libraryName: codegen?.name ?? defaultLibraryName(name),
				javaPackageName: codegen?.android?.javaPackageName ?? DEFAULT_JAVA_PACKAGE,
			},
		]
	})
}

function readBuildGradle(sourceDir) {
	for (const file of ['build.gradle', 'build.gradle.kts']) {
		const path = join(sourceDir, file)
		if (existsSync(path)) return readFileSync(path, 'utf8')
	}
	return ''
}

// Runs a Node script; returns null on success, else the start of its output.
function nodeError(args) {
	const result = spawnSync(process.execPath, args, { cwd: FIELD, encoding: 'utf8' })
	if (result.status === 0) return null
	// The parser prints its message, then the whole syntax tree: keep the message.
	return `${result.stdout}${result.stderr}`.trim().split('\n').slice(0, 12).join('\n')
}

function main() {
	const require = createRequire(join(FIELD, 'package.json'))
	const reactNative = dirname(require.resolve('react-native/package.json'))
	const codegen = dirname(require.resolve('@react-native/codegen/package.json'))
	const config = JSON.parse(
		execFileSync(join(FIELD, 'node_modules', '.bin', 'react-native'), ['config'], {
			cwd: FIELD,
			encoding: 'utf8',
			maxBuffer: 64 * 1024 * 1024,
		}),
	)
	const jobs = codegenJobs(config, {
		packageJson: (dir) => {
			const path = join(dir, 'package.json')
			return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {}
		},
		buildGradle: readBuildGradle,
	})
	const out = mkdtempSync(join(process.env.RUNNER_TEMP ?? tmpdir(), 'field-codegen-'))
	const failures = []
	try {
		for (const job of jobs) {
			const dir = join(out, job.libraryName)
			const schema = join(dir, 'schema.json')
			mkdirSync(dir, { recursive: true })
			const error =
				nodeError([
					join(codegen, 'lib/cli/combine/combine-js-to-schema-cli.js'),
					'--platform',
					'android',
					'--exclude',
					'NativeSampleTurboModule',
					schema,
					job.jsRootDir,
				]) ??
				nodeError([
					join(reactNative, 'scripts/generate-specs-cli.js'),
					'--platform',
					'android',
					'--schemaPath',
					schema,
					'--outputDir',
					dir,
					'--libraryName',
					job.libraryName,
					'--javaPackageName',
					job.javaPackageName,
				])
			console.log(`${error ? 'FAIL' : 'ok  '} ${job.name}`)
			if (error) failures.push({ name: job.name, error })
		}
	} finally {
		rmSync(out, { recursive: true, force: true })
	}
	for (const { name, error } of failures) {
		console.error(`\n${name}:\n${error}`)
		console.log(`::error::check-field-android-codegen: ${name} fails the Android codegen`)
	}
	if (failures.length > 0) {
		process.exitCode = 1
		return
	}
	console.log(`check-field-android-codegen: OK (${jobs.length} libraries)`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
