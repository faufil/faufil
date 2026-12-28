import { readFileSync } from 'node:fs'

import { db, pool, sql } from '@faufil/db'
import {
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '@faufil/shared/src/testing/router-harness'
import { afterAll, describe, expect, it } from 'vitest'

import { app } from '../index'
import { exportSlots } from '../operation-export/export-slots'
import { createMyDataRoutes } from './routes'

// A person with 1 million positions downloads « Mes données », and the process
// memory grows by less than 200 MB, under the V8 flags of the production pod (see
// `operation-export.volume.integration.test.ts`). Slow, so it runs only on request:
//   NAVIS_EXPORT_VOLUME=1 NODE_OPTIONS='--max-old-space-size=512 --max-semi-space-size=16' \
//     pnpm --filter @faufil/api exec vitest run src/my-data/my-data.volume.integration.test.ts
const POSITIONS = 1_000_000

function podNodeOptions(): string {
	const yaml = readFileSync(new URL('../../../../infra/k8s/api.yaml', import.meta.url), 'utf8')
	const value = /name: NODE_OPTIONS\s+value: (.+)/.exec(yaml)?.[1]?.trim()
	if (!value) throw new Error('NODE_OPTIONS missing from infra/k8s/api.yaml')
	return value
}

afterAll(async () => {
	await pool.end()
})

describe.runIf(process.env.NAVIS_EXPORT_VOLUME)('Mes données with 1 million positions', () => {
	it('streams with bounded memory', { timeout: 600_000 }, async () => {
		const flags = podNodeOptions()
		if (process.env.NODE_OPTIONS !== flags) {
			throw new Error(`run with NODE_OPTIONS='${flags}', the production pod's V8 flags`)
		}
		const { userId, ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		await db.execute(sql`
			INSERT INTO positions (id, operation_id, asset_id, user_id, lat, lon, accuracy, heading, speed, battery_level, captured_at)
			SELECT gen_random_uuid(), ${operation.id}, ${asset.id}, ${userId}, 45 + random(), 4 + random(), 5, 90, 3.5, 80,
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

		const routes = createMyDataRoutes({ slots: exportSlots(1) })
		const baseline = process.memoryUsage().rss
		let peak = baseline
		let bytes = 0
		const started = Date.now()
		const download = await routes.request('/', { headers: { Cookie: cookie } })
		const reader = download.body?.getReader()
		for (;;) {
			const chunk = await reader?.read()
			if (!chunk || chunk.done) break
			bytes += chunk.value.length
			peak = Math.max(peak, process.memoryUsage().rss)
		}
		const growthMb = (peak - baseline) / 1024 / 1024
		console.info(
			`[volume] ${POSITIONS} positions, ${(bytes / 1024 / 1024).toFixed(1)} MB zip in ${((Date.now() - started) / 1000).toFixed(1)} s, RSS +${growthMb.toFixed(0)} MB`,
		)
		expect(download.status).toBe(200)
		expect(growthMb).toBeLessThan(200)
	})
})
