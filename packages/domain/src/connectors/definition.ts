// §6, §7: a Connector type is code, not a database value. Each type is one
// file in this folder; adding one is a pull request, never a migration (`connectors.type`
// is plain text, checked against this catalog).

import type { ReadingsTranslator } from './readings'

export interface ConnectorCapabilities {
	battery: boolean
	heading: boolean
	speed: boolean
}

export interface ConnectorTypeDefinition {
	type: string // The stored `connectors.type` value. Lowercase, stable once shipped.
	// English name, for logs and the developer docs. The apps translate the type key.
	name: string
	// Prefilled report interval of a device of this type. The Admin can change it per device.
	defaultReportIntervalSeconds: number
	// Absent on a keyless type: without a key, its devices never call `POST /v1/readings`.
	readReadings?: ReadingsTranslator
	capabilities: ConnectorCapabilities
	// No entry key: the devices reach Faufil through the phones (a MeshCore beacon).
	keyless?: true
	// At most one Connector of this type per Organization.
	onePerOrganization?: true
}

// A device's report interval, 10 s to 24 h.
export const MIN_REPORT_INTERVAL_SECONDS = 10
export const MAX_REPORT_INTERVAL_SECONDS = 24 * 60 * 60
