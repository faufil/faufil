import type { ConnectorTypeDefinition } from './definition'

// MeshCore beacons linked to the App Terrain by Bluetooth. Their packets reach the server
// through a phone that has internet, so the Connector has no entry key. One per
// Organization: it carries the region and the position rhythm of all its Opérations.
export const meshcoreConnectorType = {
	type: 'meshcore',
	name: 'MeshCore',
	defaultReportIntervalSeconds: 300,
	capabilities: { battery: true, heading: false, speed: false },
	keyless: true,
	onePerOrganization: true,
} as const satisfies ConnectorTypeDefinition
