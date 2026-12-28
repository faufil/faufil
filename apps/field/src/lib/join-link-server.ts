// The server address a join link carries, and whether this phone can follow it.
//
// The link is untrusted input: anyone can print a QR code. So the address is checked
// before anything is shown, and no request goes to it until the person taps "Continuer"
// on the confirmation screen (ServerSwitchScreen). Never write it to an error report.

import AsyncStorage from '@react-native-async-storage/async-storage'

import { loadActiveOperationId } from './active-operation'
import { isLocalHost } from './server-address-policy'
import { SOLO_OUTING_STORAGE_KEY } from './solo-outing-store'

export interface JoinLinkServer {
	// A host on the local network takes the "Boîtier local" profile, which alone may
	// speak plain HTTP; any other host is "Mon serveur", HTTPS only.
	profileId: 'offgrid' | 'custom'
	// What setProfile receives. Always carries its port for the box, whose own
	// normalization would otherwise add the dev default (3002).
	address: string
	// `scheme://host[:port]`, port only when not the scheme's default: what two
	// addresses are compared on, and what `/instance-config` is asked at.
	apiUrl: string
	// Shown large on the confirmation screen.
	host: string
}

// Scheme, a hostname made of letters, digits, dashes and dots, an optional port. No user
// info, path, query or fragment: `https://a@b` or `https://b/x` never match.
const SERVER_ADDRESS = /^(https?):\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)*)(?::(\d{1,5}))?\/?$/i

const DEFAULT_PORTS = { http: '80', https: '443' } as const

function splitServerUrl(url: string) {
	const match = url.trim().match(SERVER_ADDRESS)
	if (!match) return null
	const scheme = match[1].toLowerCase() as keyof typeof DEFAULT_PORTS
	const port = match[3] ?? DEFAULT_PORTS[scheme]
	return {
		scheme,
		host: match[2].toLowerCase(),
		port,
		isDefaultPort: port === DEFAULT_PORTS[scheme],
	}
}

export function canonicalServerUrl(url: string): string | null {
	const parts = splitServerUrl(url)
	if (!parts) return null
	return `${parts.scheme}://${parts.host}${parts.isDefaultPort ? '' : `:${parts.port}`}`
}

// Null means "Ce lien n'est pas valide": malformed, or plain HTTP off the local network.
export function resolveJoinLinkServer(serverUrl: string): JoinLinkServer | null {
	const parts = splitServerUrl(serverUrl)
	if (!parts) return null
	const local = isLocalHost(parts.host)
	if (!local && parts.scheme !== 'https') return null
	const apiUrl = canonicalServerUrl(serverUrl) as string
	return {
		profileId: local ? 'offgrid' : 'custom',
		address: local ? `${parts.scheme}://${parts.host}:${parts.port}` : apiUrl,
		apiUrl,
		host: apiUrl.replace(/^https?:\/\//, ''),
	}
}

export function isActiveServer(server: JoinLinkServer, activeApiUrl: string): boolean {
	return canonicalServerUrl(activeApiUrl) === server.apiUrl
}

// Tracking an Operation, or a Sortie en solo running: the phone stays on its server. Both
// are read from what the phone persists, so the answer holds after a restart.
export async function isFieldActivityInProgress(): Promise<boolean> {
	try {
		const [operationId, soloOuting] = await Promise.all([
			loadActiveOperationId(),
			AsyncStorage.getItem(SOLO_OUTING_STORAGE_KEY),
		])
		return operationId !== null || soloOuting !== null
	} catch {
		// Unknown counts as running: refusing a switch costs a retry, allowing it could
		// cut a person off from the Coordination following them.
		return true
	}
}
