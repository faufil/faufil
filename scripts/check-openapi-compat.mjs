#!/usr/bin/env node
// In `/v1`, a route or a field is added, never removed. Compares
// apps/api/openapi.json with the same file at a base commit (default `HEAD^1`: in CI the
// merge commit's first parent, so `main`), and fails on any route, parameter or response
// field that disappeared, or on a new required parameter. A breaking change opens `/v2`.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const FILE = 'apps/api/openapi.json'
const METHODS = ['get', 'post', 'put', 'patch', 'delete']

function resolve(doc, schema) {
	let current = schema
	while (current?.$ref) {
		const path = current.$ref.replace(/^#\//, '').split('/')
		current = path.reduce((node, key) => node?.[key], doc)
	}
	return current
}

// Every property path a response schema can carry: `a`, `a.b`, `a[].c`, `a|0.b` (union).
function fieldPaths(doc, schema, prefix, out, seen = new Set()) {
	const node = resolve(doc, schema)
	if (!node || typeof node !== 'object' || seen.has(node)) return out
	seen.add(node)
	for (const [name, child] of Object.entries(node.properties ?? {})) {
		const path = prefix ? `${prefix}.${name}` : name
		out.add(path)
		fieldPaths(doc, child, path, out, seen)
	}
	if (node.items) fieldPaths(doc, node.items, `${prefix}[]`, out, seen)
	for (const key of ['anyOf', 'oneOf', 'allOf']) {
		for (const [index, child] of (node[key] ?? []).entries()) {
			fieldPaths(doc, child, `${prefix}|${index}`, out, seen)
		}
	}
	seen.delete(node)
	return out
}

function responseFields(doc, operation) {
	const schema = operation.responses?.['200']?.content?.['application/json']?.schema
	return fieldPaths(doc, schema, '', new Set())
}

const paramKey = (p) => `${p.in}:${p.name}`

function parameterChanges(route, before, after) {
	const beforeParams = new Set((before.parameters ?? []).map(paramKey))
	const afterParams = after.parameters ?? []
	const afterKeys = new Set(afterParams.map(paramKey))
	const removed = [...beforeParams]
		.filter((key) => !afterKeys.has(key))
		.map((key) => `${route}: parameter ${key} removed`)
	const required = afterParams
		.filter((p) => p.required && !beforeParams.has(paramKey(p)))
		.map((p) => `${route}: new required parameter ${paramKey(p)}`)
	return [...removed, ...required]
}

function routeChanges(base, current, route, before, after) {
	if (!after) return [`${route}: route removed`]
	const afterFields = responseFields(current, after)
	const fields = [...responseFields(base, before)]
		.filter((field) => !afterFields.has(field))
		.map((field) => `${route}: response field ${field} removed`)
	return [...parameterChanges(route, before, after), ...fields]
}

export function breakingChanges(base, current) {
	return Object.entries(base.paths ?? {}).flatMap(([path, baseItem]) =>
		METHODS.filter((method) => baseItem[method]).flatMap((method) =>
			routeChanges(
				base,
				current,
				`${method.toUpperCase()} ${path}`,
				baseItem[method],
				current.paths?.[path]?.[method],
			),
		),
	)
}

function main() {
	const ref = process.argv[2] ?? 'HEAD^1'
	let baseText
	try {
		baseText = execFileSync('git', ['show', `${ref}:${FILE}`], {
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'ignore'],
		})
	} catch {
		console.log(`check-openapi-compat: no ${FILE} at ${ref}, nothing to compare`)
		return
	}
	const problems = breakingChanges(JSON.parse(baseText), JSON.parse(readFileSync(FILE, 'utf8')))
	if (problems.length === 0) {
		console.log(`check-openapi-compat: /v1 keeps everything ${ref} had`)
		return
	}
	console.error(`check-openapi-compat: /v1 lost what ${ref} had (open /v2 instead):`)
	for (const problem of problems) console.error(`  - ${problem}`)
	process.exit(1)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
