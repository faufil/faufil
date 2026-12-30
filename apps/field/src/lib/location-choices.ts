import { type MessageLocationInput, parseCoordinates, rankByDistance } from '@faufil/domain'

// What « Joindre un lieu » offers (maquette 09): « Ma position », the coordinates typed in
// the search, then the POI and the Moyens of the person's Organization, nearest first. All
// of it from data the phone already keeps, so the sheet works without network.

type Location<K extends MessageLocationInput['kind']> = Extract<MessageLocationInput, { kind: K }>

export type DisabledReason = 'paused' | 'noPosition'

export interface LocationChoicesInput {
	query: string
	reading: { lat: number; lon: number; capturedAt: Date } | null // The SDK's cache
	isPaused: boolean // The person's own Moyen
	ownAssetId: string | null
	pois: ReadonlyArray<{
		id: string
		name: string
		icon: string | null
		poiTypeId: string | null
		lat: number
		lon: number
	}>
	// `position.listMyOrganizationCurrentAssets`: the Moyens the map shows.
	positions: ReadonlyArray<{
		assetId: string
		assetName: string
		icon: string
		color: string
		lat: number
		lon: number
		lastCapturedAt: Date | string // An ISO string over the wire
		statusCode?: string | null // Absent from a copy cached by an older version
	}>
	// `assignment.listMyOrganizationRoster`: every crewed Moyen, with or without a position.
	roster: ReadonlyArray<{
		assetId: string
		assetName: string
		assetTypeIcon: string
		statusCode: string | null
	}>
	locale: string
}

export interface PoiLocationChoice {
	location: Location<'poi'>
	poiTypeId: string | null
	distanceMeters: number | null
}

export interface AssetLocationChoice {
	id: string
	name: string
	icon: string
	color: string | null
	seenAt: Date | null
	disabled: DisabledReason | null
	location: Location<'asset'> | null // null when greyed
}

export interface LocationChoices {
	self: { location: Location<'self'> | null; disabled: DisabledReason | null }
	point: Location<'point'> | null // The search text read as coordinates
	pois: PoiLocationChoice[]
	assets: AssetLocationChoice[]
}

function selfChoice({ reading, isPaused }: LocationChoicesInput): LocationChoices['self'] {
	if (isPaused) return { location: null, disabled: 'paused' }
	if (!reading) return { location: null, disabled: 'noPosition' }
	const { lat, lon, capturedAt } = reading
	return {
		location: { kind: 'self', lat, lon, positionAt: capturedAt.toISOString() },
		disabled: null,
	}
}

function typedPoint(query: string): Location<'point'> | null {
	const parsed = parseCoordinates(query)
	const first = parsed.ok ? parsed.readings[0] : undefined
	return first ? { kind: 'point', lat: first.lat, lon: first.lon } : null
}

// The map search's rule: the name contains the text, whatever the case.
function matching<T extends { name: string }>(items: readonly T[], query: string): T[] {
	const needle = query.toLowerCase()
	return items.filter((item) => item.name.toLowerCase().includes(needle))
}

function poiChoices(input: LocationChoicesInput, query: string): PoiLocationChoice[] {
	const pois = matching(input.pois, query)
	return rankByDistance(pois, input.reading, pois.length, input.locale).map(
		({ item, distanceMeters }) => ({
			location: {
				kind: 'poi',
				id: item.id,
				name: item.name,
				...(item.icon ? { icon: item.icon } : {}),
				lat: item.lat,
				lon: item.lon,
			},
			poiTypeId: item.poiTypeId,
			distanceMeters,
		}),
	)
}

interface KnownAsset {
	id: string
	name: string
	icon: string
	color: string | null
	paused: boolean
	position: { lat: number; lon: number; at: Date } | null
}

// The two lists merged by Moyen: a crewed Moyen without position is in the roster only,
// one without crew in the positions only, a Moyen crewed by two people twice in the roster.
function knownAssets(input: LocationChoicesInput): KnownAsset[] {
	const byId = new Map<string, KnownAsset>()
	for (const row of input.roster) {
		const known = byId.get(row.assetId)
		const paused = row.statusCode === 'unavailable' || !!known?.paused
		byId.set(row.assetId, {
			id: row.assetId,
			name: row.assetName,
			icon: row.assetTypeIcon,
			color: null,
			position: null,
			paused,
		})
	}
	for (const row of input.positions) {
		const at = { lat: row.lat, lon: row.lon, at: new Date(row.lastCapturedAt) }
		const known = byId.get(row.assetId)
		byId.set(row.assetId, {
			id: row.assetId,
			name: row.assetName,
			icon: row.icon,
			color: row.color,
			paused: row.statusCode === 'unavailable' || (known?.paused ?? false),
			position: at,
		})
	}
	byId.delete(input.ownAssetId ?? '')
	return [...byId.values()]
}

function assetChoice(asset: KnownAsset): AssetLocationChoice {
	const { id, name, icon, color, position } = asset
	const disabled = asset.paused ? 'paused' : position ? null : 'noPosition'
	const location: Location<'asset'> | null =
		disabled || !position
			? null
			: {
					kind: 'asset',
					id,
					name,
					icon,
					lat: position.lat,
					lon: position.lon,
					positionAt: position.at.toISOString(),
				}
	return { id, name, icon, color, seenAt: position?.at ?? null, disabled, location }
}

// The joinable Moyens nearest first, then those greyed: no position, then in Pause.
function assetChoices(input: LocationChoicesInput, query: string): AssetLocationChoice[] {
	const all = knownAssets(input)
	const matched = matching(all, query)
	const located = matched.flatMap((asset) =>
		asset.position && !asset.paused ? [{ ...asset, ...asset.position }] : [],
	)
	const ranked = rankByDistance(located, input.reading, located.length, input.locale)
	const byName = (a: KnownAsset, b: KnownAsset) =>
		a.name.localeCompare(b.name, input.locale, { sensitivity: 'base' })
	const unlocated = matched.filter((asset) => !asset.position && !asset.paused).sort(byName)
	const paused = matched.filter((asset) => asset.paused).sort(byName)
	return [...ranked.map(({ item }) => item), ...unlocated, ...paused].map(assetChoice)
}

export function resolveLocationChoices(input: LocationChoicesInput): LocationChoices {
	const query = input.query.trim()
	return {
		self: selfChoice(input),
		point: query ? typedPoint(query) : null,
		pois: poiChoices(input, query),
		assets: assetChoices(input, query),
	}
}
