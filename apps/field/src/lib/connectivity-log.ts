import { logDiagnosticEvent } from './diagnostic-log'

// Several listeners read the network: only a change is written, once. The network type only
// (wifi, cellular, none...), never the Wi-Fi name nor an address.
let last: string | null = null

export function logConnectivity(online: boolean, type: string): void {
	const key = `${online ? 'online' : 'offline'} (${type})`
	if (key === last) return
	last = key
	logDiagnosticEvent('info', `[network] ${key}`)
}
