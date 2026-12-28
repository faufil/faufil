#!/usr/bin/env node
// Signs in to Faufil in the browser (OAuth 2.1, authorization code with PKCE), then lists
// the Operations of the person who accepted. Node.js 20 or later, no dependency.
//
//   FAUFIL_API=https://api.faufil.app FAUFIL_CLIENT_ID=<client id> node list-operations.mjs
//
// The Application is declared on the instance as Installed software, with the return
// address http://127.0.0.1/callback and the permission operations:read.
import { createHash, randomBytes } from 'node:crypto'
import { createServer } from 'node:http'

const api = (process.env.FAUFIL_API ?? 'https://api.faufil.app').replace(/\/+$/, '')
const clientId = process.env.FAUFIL_CLIENT_ID
if (!clientId) {
	console.error('Set FAUFIL_CLIENT_ID to the client id of your Application.')
	process.exit(1)
}

// 1. A random secret for this sign-in. Only its hash goes in the browser's address.
const verifier = randomBytes(32).toString('base64url')
const challenge = createHash('sha256').update(verifier).digest('base64url')
const state = randomBytes(16).toString('base64url')

// 2. A free port on this computer, where the browser comes back with the code.
const server = createServer()
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const redirectUri = `http://127.0.0.1:${server.address().port}/callback`

const authorize = new URL('/api/auth/oauth2/authorize', api)
authorize.search = new URLSearchParams({
	response_type: 'code',
	client_id: clientId,
	redirect_uri: redirectUri,
	scope: 'operations:read',
	state,
	code_challenge: challenge,
	code_challenge_method: 'S256',
}).toString()
console.log('Open this address in your browser, sign in and accept:')
console.log(authorize.toString())

const back = await new Promise((resolve) => {
	server.on('request', (request, response) => {
		const url = new URL(request.url, redirectUri)
		if (url.pathname !== '/callback') return response.writeHead(404).end()
		response.end('Done. You can close this window.')
		server.close()
		resolve(url.searchParams)
	})
})
if (back.get('state') !== state) throw new Error('The answer does not match this sign-in.')
if (back.get('error')) throw new Error(`Authorization refused: ${back.get('error')}`)

// 3. The code and the secret, exchanged for an access token.
const tokenResponse = await fetch(new URL('/api/auth/oauth2/token', api), {
	method: 'POST',
	headers: { 'content-type': 'application/x-www-form-urlencoded' },
	body: new URLSearchParams({
		grant_type: 'authorization_code',
		code: back.get('code') ?? '',
		redirect_uri: redirectUri,
		code_verifier: verifier,
		client_id: clientId,
	}),
})
const tokens = await tokenResponse.json()
if (!tokenResponse.ok) throw new Error(`Token refused: ${tokens.error}`)

// 4. A call to the API, with the token.
const response = await fetch(new URL('/v1/operations', api), {
	headers: { authorization: `Bearer ${tokens.access_token}` },
})
const body = await response.json()
if (!response.ok) throw new Error(`${body.code}: ${body.message}`)

for (const operation of body.operations) {
	console.log(`${operation.name} (${operation.status}, ${operation.role})`)
}
