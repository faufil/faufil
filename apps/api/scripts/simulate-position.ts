// Manual QA tool — simulates an App Terrain reporting positions via `position.report`,
// standing in for the real App Terrain (not built yet — this session is scoped to
// App PC + backend only, see the position-tracking plan). Requires
// an existing user (email/password) who already has an active Assignment on the given
// Operation, set up and opened beforehand via the App PC UI (in preparation, none is kept).
//
// Usage:
//   pnpm --filter @faufil/api simulate:position -- \
//     --email=someone@example.test --password=... --operationId=... \
//     [--lat=48.8566] [--lon=2.3522] [--intervalMs=3000]

import type { AppRouter } from '@faufil/shared'
import { createTRPCClient, httpBatchLink } from '@trpc/client'

const API_URL = process.env.VITE_API_URL ?? 'http://localhost:3002'

// The sign-in Origin header must be one the server trusts — Better Auth's
// `trustedOrigins` is `FAUFIL_WEB_ORIGIN` split on ',' (packages/db/src/auth.ts). Falls
// back to the dev origin locally. Same first-entry rule as @faufil/shared's getWebOrigin.
const WEB_ORIGIN = process.env.FAUFIL_WEB_ORIGIN?.split(',')[0]?.trim() || 'http://localhost:5173'

function parseArgs(): Map<string, string> {
	const args = new Map<string, string>()
	for (const arg of process.argv.slice(2)) {
		const [key, value] = arg.replace(/^--/, '').split('=')
		if (key && value !== undefined) args.set(key, value)
	}
	return args
}

// Same REST sign-in used by e2e's test-helpers.ts — Origin header required by Better
// Auth's trustedOrigins check for a non-browser request.
async function signIn(email: string, password: string): Promise<string> {
	const response = await fetch(`${API_URL}/api/auth/sign-in/email`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Origin: WEB_ORIGIN },
		body: JSON.stringify({ email, password }),
	})
	if (!response.ok) {
		throw new Error(`sign-in failed: ${response.status} ${await response.text()}`)
	}
	const cookies = response.headers.getSetCookie()
	if (cookies.length === 0) throw new Error('sign-in succeeded but no session cookie was returned')
	return cookies.map((cookie) => cookie.split(';')[0]).join('; ')
}

function jitter(base: number, radiusDegrees: number): number {
	return base + (Math.random() - 0.5) * 2 * radiusDegrees
}

async function main() {
	const args = parseArgs()
	const email = args.get('email')
	const password = args.get('password')
	const operationId = args.get('operationId')
	if (!email || !password || !operationId) {
		console.error(
			'Usage: --email=... --password=... --operationId=... [--lat=] [--lon=] [--intervalMs=]',
		)
		process.exit(1)
	}

	const baseLat = Number(args.get('lat') ?? 48.8566)
	const baseLon = Number(args.get('lon') ?? 2.3522)
	const intervalMs = Number(args.get('intervalMs') ?? 3000)

	const cookie = await signIn(email, password)
	const client = createTRPCClient<AppRouter>({
		links: [httpBatchLink({ url: `${API_URL}/trpc`, headers: () => ({ cookie }) })],
	})

	console.log(
		`Simulating position reports for ${email} on operation ${operationId} every ${intervalMs}ms`,
	)

	setInterval(() => {
		const lat = jitter(baseLat, 0.002)
		const lon = jitter(baseLon, 0.002)
		const accuracy = 5 + Math.random() * 15
		client.position.report
			.mutate({
				operationId,
				lat,
				lon,
				accuracy,
				heading: Math.random() * 360,
				speed: Math.random() * 5,
				batteryLevel: Math.round(50 + Math.random() * 50),
				capturedAt: new Date(),
			})
			.then(() => console.log(`reported ${lat.toFixed(5)},${lon.toFixed(5)}`))
			.catch((error) => console.error('report failed', error))
	}, intervalMs)
}

main()
