// What an Opération sets for its beacons: the network, the MeshCore region on the public one,
// and how often a position goes out. The server stores the choice and the phone applies it,
// both reading the values here.
import { NETWORKS, type Network, type NetworkKind, REGION_KEYS } from './radio'

// « Entre nos balises » (`own`, the default) or « Réseau public ». Stored per Opération.
export const OPERATION_NETWORKS = ['own', 'public'] as const
export type OperationNetwork = (typeof OPERATION_NETWORKS)[number]
export const DEFAULT_OPERATION_NETWORK: OperationNetwork = 'own'

// The Bluetooth trial saved its network as `team` on the phones that ran it, so the radio
// table keeps that name for `own`.
const RADIO_NETWORK: Record<OperationNetwork, NetworkKind> = { own: 'team', public: 'public' }

export function operationNetwork(network: OperationNetwork): Network {
	const { radio, region } = NETWORKS[RADIO_NETWORK[network]]
	return { radio: { ...radio }, region }
}

// The world region the Connector is set for. Only Europe has its frequencies in `NETWORKS`.
export const WORLD_REGIONS = ['europe'] as const

// The MeshCore regions (flood scopes) a public network can carry, `fr` by default.
export const MESHCORE_REGIONS = Object.keys(REGION_KEYS)
export const DEFAULT_MESHCORE_REGION = 'fr'

// How often a phone without internet sends its position by radio. The public network is
// shared with everyone around: never more than once every 15 minutes there.
export const POSITION_INTERVAL_SECONDS = {
	default: 5 * 60,
	min: 2 * 60,
	max: 60 * 60,
	publicMin: 15 * 60,
} as const

export function positionIntervalFor(network: OperationNetwork, configuredSeconds: number): number {
	const floor = network === 'public' ? POSITION_INTERVAL_SECONDS.publicMin : 0
	return Math.max(configuredSeconds, floor, POSITION_INTERVAL_SECONDS.min)
}

// The Opération's private channel: a name of at most 31 bytes (the beacon keeps 32 with the
// terminating zero) and a secret of `CHANNEL_SECRET_BYTES`.
export const CHANNEL_NAME_PREFIX = 'faufil-'
