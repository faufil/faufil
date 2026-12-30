import type { ConnectorTypeDefinition } from './definition'
import { readGenericReadings } from './readings'
// The common format, for a program outside the repository that sends readings itself.
export const genericConnectorType = {
	type: 'generic',
	name: 'Generic',
	defaultReportIntervalSeconds: 300,
	capabilities: { battery: true, heading: true, speed: true },
	readReadings: readGenericReadings,
} as const satisfies ConnectorTypeDefinition
