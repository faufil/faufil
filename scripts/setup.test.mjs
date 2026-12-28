import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { copyEnvFiles, parseArgs, portsToCheck } from './setup.mjs'

function fixture() {
	const dir = mkdtempSync(join(tmpdir(), 'setup-'))
	mkdirSync(join(dir, 'apps/api'), { recursive: true })
	mkdirSync(join(dir, 'apps/command'), { recursive: true })
	writeFileSync(join(dir, 'apps/api/.env.example'), 'A=1\n')
	writeFileSync(join(dir, 'apps/command/.env.example'), 'B=1\n')
	return dir
}

test('copyEnvFiles copie les .env absents', () => {
	const dir = fixture()
	assert.deepEqual(copyEnvFiles(dir), ['apps/api/.env', 'apps/command/.env'])
	assert.equal(readFileSync(join(dir, 'apps/api/.env'), 'utf8'), 'A=1\n')
})

test('relancé une seconde fois : rien de copié, .env modifiés intacts', () => {
	const dir = fixture()
	copyEnvFiles(dir)
	writeFileSync(join(dir, 'apps/api/.env'), 'A=custom\n')
	assert.deepEqual(copyEnvFiles(dir), [])
	assert.equal(readFileSync(join(dir, 'apps/api/.env'), 'utf8'), 'A=custom\n')
})

test('portsToCheck ignore les ports de nos conteneurs déjà démarrés', () => {
	assert.equal(portsToCheck([]).length, 4)
	const ports = portsToCheck(['postgres', 'maildev']).map((p) => p.port)
	assert.deepEqual(ports, [1883])
})

test('parseArgs', () => {
	assert.deepEqual(parseArgs([]), { demo: false, email: undefined, password: undefined })
	assert.equal(parseArgs(['--demo', '--email=a@b.c', '--password=x']).email, 'a@b.c')
	assert.throws(() => parseArgs(['--nope']))
})
