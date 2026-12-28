import { readFileSync } from 'node:fs'

import { assets, db, eq, pool, sql } from '@faufil/db'
import {
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '@faufil/shared/src/testing/router-harness'
import { afterAll, describe, expect, it } from 'vitest'

import { app } from '../index'
import { createOperationExportRoutes } from './routes'

// A 1 million position export completes, and the process memory grows by less
// than 200 MB, from the first export of a fresh process. Measured under the V8 flags of
// the production pod (`infra/k8s/api.yaml`): uncapped, V8 widens the young generation
// by ~130 MB on its own. Slow (about a minute), so it runs only on request:
//   NAVIS_EXPORT_VOLUME=1 NODE_OPTIONS='--max-old-space-size=512 --max-semi-space-size=16' \
//     pnpm --filter @faufil/api exec vitest run src/operation-export/operation-export.volume.integration.test.ts
const POSITIONS = 1_000_000
const ASSETS = 20

function podNodeOptions(): string {
	const yaml = readFileSync(new URL('../../../../infra/k8s/api.yaml', import.meta.url), 'utf8')
	const value = /name: NODE_OPTIONS\s+value: (.+)/.exec(yaml)?.[1]?.trim()
	if (!value) throw new Error('NODE_OPTIONS missing from infra/k8s/api.yaml')
	return value
}

afterAll(async () => {
	await pool.end()
})

describe.runIf(process.env.NAVIS_EXPORT_VOLUME)('a 1 million position export', () => {
	it('streams with bounded memory', { timeout: 600_000 }, async () => {
		const flags = podNodeOptions()
		if (process.env.NODE_OPTIONS !== flags) {
			throw new Error(`run with NODE_OPTIONS='${flags}', the production pod's V8 flags`)
		}
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const [template] = await db.select().from(assets).where(eq(assets.id, asset.id))
		if (!template) throw new Error('no asset')
		const ids = [asset.id]
		for (let i = 1; i < ASSETS; i++) {
			const id = crypto.randomUUID()
			await db.insert(assets).values({ ...template, id, name: `Moyen ${i}` })
			ids.push(id)
		}
		await db.execute(sql`
			INSERT INTO asset_position_history (id, asset_id, operation_id, lat, lon, heading, speed, captured_at)
			SELECT gen_random_uuid(), (${sql.raw(`ARRAY['${ids.join("','")}']::uuid[]`)})[1 + n % ${ASSETS}],
				${operation.id}, 45 + random(), 4 + random(), 90, 3.5,
				timestamptz '2026-12-20 08:00:00Z' + n * interval '1 second'
			FROM generate_series(1, ${POSITIONS}) AS n`)

		const res = await app.request('/api/auth/sign-in/email', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
			body: JSON.stringify({
				email: ctx.session?.user.email,
				password: 'correct-horse-battery-staple',
			}),
		})
		const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0] as string

		const routes = createOperationExportRoutes()
		async function measure() {
			const baseline = process.memoryUsage().rss
			let peak = baseline
			let bytes = 0
			const started = Date.now()
			const download = await routes.request(`/${operation.id}?data=traces,positions`, {
				headers: { Cookie: cookie },
			})
			const reader = download.body?.getReader()
			for (;;) {
				const chunk = await reader?.read()
				if (!chunk || chunk.done) break
				bytes += chunk.value.length
				peak = Math.max(peak, process.memoryUsage().rss)
			}
			const growthMb = (peak - baseline) / 1024 / 1024
			const seconds = (Date.now() - started) / 1000
			console.info(
				`[volume] ${POSITIONS} positions, ${(bytes / 1024 / 1024).toFixed(1)} MB zip in ${seconds.toFixed(1)} s, RSS +${growthMb.toFixed(0)} MB`,
			)
			return { status: download.status, growthMb }
		}

		// The first export of a fresh process is the worst case (measured +79 to +105 MB);
		// the second one reuses the heap the first one grew.
		const first = await measure()
		const second = await measure()
		expect(first.status).toBe(200)
		expect(second.status).toBe(200)
		expect(first.growthMb).toBeLessThan(200)
		expect(second.growthMb).toBeLessThan(200)
	})
})
