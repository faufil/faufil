#!/usr/bin/env node
// `pnpm run setup` : démarrage local en une commande. Le `run` est obligatoire :
// `pnpm setup` seul est une commande native de pnpm (config du PATH) qui masque ce script.
//
//   pnpm run setup                                 prépare l'infra et la base, idempotent
//   pnpm run setup --demo --email=… --password=…   sème en plus l'Opération de démo
//
// Étapes : Docker disponible, ports libres (sauf ceux déjà tenus par NOS conteneurs,
// sinon un second lancement échouerait), .env copiés sans écraser, postgres/mqtt/maildev
// démarrés, attente de Postgres, migrations. `--demo` a besoin de l'API qui tourne
// (`pnpm dev:web`) et d'un compte avec mot de passe : le seed ne parle qu'à l'API publique.

import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync } from 'node:fs'
import { createServer } from 'node:net'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const SERVICES = ['postgres', 'mqtt', 'maildev']

// Ports publiés par docker-compose.yml pour chaque service démarré ici.
export const PORTS = [
	{ port: 5432, service: 'postgres', label: 'Postgres' },
	{ port: 1883, service: 'mqtt', label: 'MQTT (Mosquitto)' },
	{ port: 1025, service: 'maildev', label: 'SMTP de dev (Maildev)' },
	{ port: 1080, service: 'maildev', label: 'interface Maildev' },
]

export const ENV_FILES = [
	{ example: 'apps/api/.env.example', target: 'apps/api/.env' },
	{ example: 'apps/command/.env.example', target: 'apps/command/.env' },
]

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

/** Ports à vérifier : ceux dont le service Compose ne tourne pas déjà. */
export function portsToCheck(runningServices) {
	return PORTS.filter((p) => !runningServices.includes(p.service))
}

/** Copie chaque `.env.example` absent ; ne touche jamais à un `.env` existant. */
export function copyEnvFiles(baseDir, files = ENV_FILES) {
	const copied = []
	for (const { example, target } of files) {
		const to = join(baseDir, target)
		if (existsSync(to)) continue
		copyFileSync(join(baseDir, example), to)
		copied.push(target)
	}
	return copied
}

export function parseArgs(argv) {
	const opts = { demo: false, email: undefined, password: undefined }
	for (const arg of argv) {
		if (arg === '--demo') opts.demo = true
		else if (arg.startsWith('--email=')) opts.email = arg.slice('--email='.length)
		else if (arg.startsWith('--password=')) opts.password = arg.slice('--password='.length)
		else throw new Error(`Option inconnue : ${arg}`)
	}
	return opts
}

function isPortFree(port) {
	return new Promise((resolve) => {
		const server = createServer()
		server.once('error', () => resolve(false))
		server.once('listening', () => server.close(() => resolve(true)))
		server.listen(port)
	})
}

function run(cmd, args, { capture = false } = {}) {
	const res = spawnSync(cmd, args, {
		cwd: root,
		encoding: 'utf8',
		stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
	})
	return { ok: res.status === 0, out: res.stdout ?? '' }
}

function fail(message) {
	console.error(`\n✗ ${message}`)
	process.exit(1)
}

function runningComposeServices() {
	const res = run('docker', ['compose', 'ps', '--services', '--status', 'running'], {
		capture: true,
	})
	return res.ok ? res.out.split('\n').filter(Boolean) : []
}

async function waitForPostgres(timeoutMs = 90_000) {
	const deadline = Date.now() + timeoutMs
	while (Date.now() < deadline) {
		const res = run(
			'docker',
			['compose', 'exec', '-T', 'postgres', 'pg_isready', '-U', 'navis', '-d', 'navis'],
			{ capture: true },
		)
		if (res.ok) return
		await new Promise((r) => setTimeout(r, 2000))
	}
	fail('Postgres ne répond pas après 90 s. Voir `docker compose logs postgres`.')
}

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: the setup steps run in order and each one stops the script on failure
async function main() {
	let opts
	try {
		opts = parseArgs(process.argv.slice(2))
	} catch (e) {
		fail(e.message)
	}
	if (opts.demo && !(opts.email && opts.password)) {
		fail(
			'--demo demande --email=<admin> --password=<…> (compte avec mot de passe). Voir docs/demo-operation.md.',
		)
	}

	console.log('→ Docker')
	if (!run('docker', ['info'], { capture: true }).ok) {
		fail('Docker ne répond pas. Installe-le ou démarre-le, puis relance `pnpm run setup`.')
	}

	console.log('→ Ports')
	const busy = []
	for (const p of portsToCheck(runningComposeServices())) {
		if (!(await isPortFree(p.port))) busy.push(p)
	}
	if (busy.length > 0) {
		const lines = busy.map(
			(p) => `  - ${p.port} (${p.label}) est déjà utilisé par un autre processus`,
		)
		fail(
			`Ports occupés :\n${lines.join('\n')}\nLibère-les (ou arrête le service concerné) puis relance.`,
		)
	}

	console.log('→ Fichiers .env')
	const copied = copyEnvFiles(root)
	console.log(copied.length ? `  créés : ${copied.join(', ')}` : '  déjà présents, rien à copier')

	console.log(`→ docker compose up -d ${SERVICES.join(' ')}`)
	if (!run('docker', ['compose', 'up', '-d', ...SERVICES]).ok) fail('docker compose up a échoué.')

	console.log('→ Attente de Postgres')
	await waitForPostgres()

	console.log('→ Migrations')
	if (!run('pnpm', ['--filter', '@faufil/db', 'db:migrate']).ok) fail('Les migrations ont échoué.')

	if (opts.demo) {
		console.log('→ Opération de démo')
		const api = process.env.VITE_API_URL ?? 'http://localhost:3002'
		const alive = await fetch(api).then(
			() => true,
			() => false,
		)
		if (!alive) {
			fail(
				`L'API ne répond pas sur ${api}. Lance \`pnpm dev:web\` dans un autre terminal, puis relance.`,
			)
		}
		const seed = run('pnpm', [
			'--filter',
			'@faufil/api',
			'seed:demo',
			'--',
			`--email=${opts.email}`,
			`--password=${opts.password}`,
		])
		if (!seed.ok) fail('Le seed de démo a échoué.')
	}

	console.log('\n✓ Prêt. Lance `pnpm dev:web` (API :3002, App PC :5173).')
	if (!opts.demo) {
		console.log("  Au premier lancement, l'App PC ouvre l'assistant qui crée le premier compte.")
	}
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
