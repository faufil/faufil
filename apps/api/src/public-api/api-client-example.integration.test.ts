// The example of the developer docs, examples/api-client/list-operations.mjs, run as
// is against a listening API. The test plays the browser: sign-in with the code, consent,
// then the return to the script's own port. The docs page shows this very file.
import { type ChildProcess, spawn } from 'node:child_process'
import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'

import { db, eq, instanceManagers, pool, users } from '@faufil/db'
import type { Context } from '@faufil/shared'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
} from '@faufil/shared/src/testing/router-harness'
import { serve } from '@hono/node-server'
import { afterAll, describe, expect, it } from 'vitest'

import {
	CookieJar,
	type Person,
	createPerson,
	location,
	oauthQuery,
	postConsent,
	signInWithTwoFactor,
} from '../application-oauth-test-helpers'
import { app } from '../index'

const EXAMPLE = fileURLToPath(
	new URL('../../../../examples/api-client/list-operations.mjs', import.meta.url),
)

const server = serve({ fetch: app.fetch, port: 0, hostname: '127.0.0.1' })

afterAll(async () => {
	server.close()
	await pool.end()
})

async function contextOf(person: Person): Promise<Context> {
	const [user] = await db.select().from(users).where(eq(users.id, person.userId))
	if (!user) throw new Error('no user')
	const now = new Date()
	const session = {
		id: `seed-${user.id}`,
		token: '',
		userId: user.id,
		createdAt: now,
		updatedAt: now,
		expiresAt: now,
	}
	return { session: { session, user } }
}

// What the docs ask the Instance Manager to declare.
async function declareExample(manager: Person): Promise<string> {
	await db.insert(instanceManagers).values({ userId: manager.userId })
	const declared = await createCaller(await contextOf(manager)).instanceApplication.declare({
		name: 'Liste des opérations',
		kind: 'installed',
		redirectUris: ['http://127.0.0.1/callback'],
		permissions: ['operations:read'],
	})
	return declared.clientId
}

function run(clientId: string, api: string) {
	const child = spawn(process.execPath, [EXAMPLE], {
		env: { ...process.env, FAUFIL_API: api, FAUFIL_CLIENT_ID: clientId },
	})
	let stdout = ''
	let stderr = ''
	child.stdout.on('data', (chunk) => {
		stdout += chunk
	})
	child.stderr.on('data', (chunk) => {
		stderr += chunk
	})
	const exited = new Promise<number | null>((resolve) => child.on('exit', resolve))
	const authorizeUrl = new Promise<URL>((resolve, reject) => {
		child.stdout.on('data', () => {
			const line = stdout.split('\n').find((text) => text.startsWith('http'))
			if (line) resolve(new URL(line))
		})
		exited.then(() => reject(new Error(`the example ended early: ${stderr}`)))
	})
	return { child, authorizeUrl, exited, output: () => ({ stdout, stderr }) }
}

// The browser: the address the script printed, sign-in with the code, « Autoriser », then
// the return address, on the script's port.
async function actAsBrowser(person: Person, authorizeUrl: URL) {
	const jar = new CookieJar()
	const authorize = await app.request(`${authorizeUrl.pathname}${authorizeUrl.search}`)
	jar.store(authorize)
	const login = location(authorize)
	const consentPage = new URL(await signInWithTwoFactor(person, jar, oauthQuery(login)))
	const consent = await postConsent(jar, oauthQuery(consentPage))
	expect(consent.status).toBe(200)
	const back = new URL(((await consent.json()) as { url: string }).url)
	expect(back.hostname).toBe('127.0.0.1')
	expect((await fetch(back)).status).toBe(200)
}

describe('examples/api-client/list-operations.mjs', () => {
	let child: ChildProcess | undefined
	afterAll(() => {
		child?.kill()
	})

	it('signs in through the browser and lists the Operations', async () => {
		const clientId = await declareExample(await createPerson())
		const person = await createPerson()
		const ctx = await contextOf(person)
		await createOperationWithAssetAs(ctx, (await createOrganizationAs(ctx)).id)

		const { port } = server.address() as AddressInfo
		const example = run(clientId, `http://127.0.0.1:${port}`)
		child = example.child
		await actAsBrowser(person, await example.authorizeUrl)

		const code = await example.exited
		const { stdout, stderr } = example.output()
		expect(stderr).toBe('')
		expect(code).toBe(0)
		expect(stdout).toContain('Position Test Op (PREPARING, ADMIN)')
	}, 30_000)
})
