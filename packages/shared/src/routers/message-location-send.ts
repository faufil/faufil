import { assets, db, eq, inArray, pointsOfInterest } from '@faufil/db'
import {
	type CreateMessageInput,
	type MessageLocation,
	type MessageMention,
	type OperationRole,
	isPcRole,
	messageLocationLabel,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { isAssetPaused, resolveOwnOrganizationId } from '../position-report'

interface Author {
	userId: string
	operationId: string
	role: OperationRole
	// The Moyen the author crews, whose Pause guards « Ma position ».
	assetId: string | null
}

function notInOperation(what: string): TRPCError {
	return new TRPCError({ code: 'BAD_REQUEST', message: `${what} is not part of this Operation` })
}

type LocationInput = NonNullable<CreateMessageInput['location']>
type PoiInput = Extract<LocationInput, { kind: 'poi' }>
type AssetInput = Extract<LocationInput, { kind: 'asset' }>
type SelfInput = Extract<LocationInput, { kind: 'self' }>
type FrozenPosition = Pick<MessageLocation, 'lat' | 'lon' | 'positionAt'>

const NO_POSITION: FrozenPosition = { lat: null, lon: null, positionAt: null }

// The position sent, unless its Moyen is gone (or absent) or in Pause when the message
// reaches us: nothing vouches for it then. The offset sent is stored as UTC.
async function guardedPosition(
	location: AssetInput | SelfInput,
	assetId: string | null,
): Promise<FrozenPosition> {
	const { lat, lon, positionAt } = location
	if (lat === undefined || lon === undefined || positionAt === undefined) return NO_POSITION
	if (assetId === null || (await isAssetPaused(assetId))) return NO_POSITION
	return { lat, lon, positionAt: new Date(positionAt).toISOString() }
}

async function resolvePoi(location: PoiInput, author: Author): Promise<MessageLocation> {
	const [poi] = await db
		.select({ operationId: pointsOfInterest.operationId })
		.from(pointsOfInterest)
		.where(eq(pointsOfInterest.id, location.id))
	if (poi && poi.operationId !== author.operationId) throw notInOperation('POI')
	return { ...location, icon: location.icon ?? null, positionAt: null }
}

// Whether the Moyen still exists; throws when the author may not join it.
async function findJoinableAsset(location: AssetInput, author: Author): Promise<boolean> {
	const [asset] = await db
		.select({ operationId: assets.operationId, organizationId: assets.organizationId })
		.from(assets)
		.where(eq(assets.id, location.id))
	if (!asset) return false
	if (asset.operationId !== author.operationId) throw notInOperation('Asset')
	if (isPcRole(author.role)) return true
	const own = await resolveOwnOrganizationId(author.userId, author.operationId)
	if (asset.organizationId !== own) {
		throw new TRPCError({ code: 'FORBIDDEN', message: 'Asset is not visible to the author' })
	}
	return true
}

async function resolveAsset(location: AssetInput, author: Author): Promise<MessageLocation> {
	const exists = await findJoinableAsset(location, author)
	// A Moyen gone, or in Pause now, keeps its name without coordinates.
	const position = await guardedPosition(location, exists ? location.id : null)
	const { id, name } = location
	return { kind: 'asset', id, name, icon: location.icon ?? null, ...position }
}

// « Ma position » is the field's own: the PC has none to join.
async function resolveSelf(location: SelfInput, author: Author): Promise<MessageLocation> {
	if (isPcRole(author.role)) {
		throw new TRPCError({
			code: 'BAD_REQUEST',
			message: 'Only a field author joins their position',
		})
	}
	const position = await guardedPosition(location, author.assetId)
	return { kind: 'self', id: null, name: null, icon: null, ...position }
}

// The place a Message carries, with the values its author froze at writing.
// A POI gone meanwhile (the message waited offline) keeps those values, a Moyen gone keeps
// its name; one of another Operation is refused. A field author joins only the Moyens of their own
// Organization, the ones their map shows (`field-position-visibility.ts`). A Moyen in
// Pause when the message reaches us keeps its name and loses its coordinates, and so does
// « Ma position » when its author is in Pause: the same guarantee as `resolveSendPosition`.
export async function resolveSendLocation(
	input: CreateMessageInput,
	author: Author,
): Promise<MessageLocation | null> {
	const location = input.location
	if (!location) return null
	if (location.kind === 'point') {
		return { ...location, id: null, name: null, icon: null, positionAt: null }
	}
	if (location.kind === 'self') return resolveSelf(location, author)
	return location.kind === 'poi' ? resolvePoi(location, author) : resolveAsset(location, author)
}

// A mention of a Moyen of another Operation is refused; one deleted since the
// writing drops out, the message stays.
export async function resolveSendMentions(
	input: CreateMessageInput,
	operationId: string,
): Promise<MessageMention[]> {
	const mentions = input.mentions ?? []
	if (mentions.length === 0) return []
	const rows = await db
		.select({ id: assets.id, operationId: assets.operationId })
		.from(assets)
		.where(inArray(assets.id, [...new Set(mentions.map((mention) => mention.assetId))]))
	const existing = new Set(rows.map((row) => row.id))
	if (rows.some((row) => row.operationId !== operationId)) throw notInOperation('Mentioned asset')
	return mentions.filter((mention) => existing.has(mention.assetId))
}

// The text, place and mentions a Message is written with. Without text, the place's label
// stands in for it (`messageLocationLabel`), so older clients and the Journal read it.
export async function resolveSendContent(
	input: CreateMessageInput,
	identity: Omit<Author, 'operationId'>,
) {
	const author = { ...identity, operationId: input.operationId }
	const location = await resolveSendLocation(input, author)
	const mentions = await resolveSendMentions(input, author.operationId)
	const text = input.text === '' && location ? messageLocationLabel(location) : input.text
	return { text, location, mentions }
}
