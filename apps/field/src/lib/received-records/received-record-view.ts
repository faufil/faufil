import { sendChannelColors } from '@faufil/design-tokens'
import { type IconName, base64UrlEncode, resolveSmsShortId } from '@faufil/domain'

import type { ChannelKind } from '../message-channels'
import type { TimelineMessage } from '../message-timeline'
import type { RouterOutputs } from '../trpc'
import type { ReadReceivedRecord } from './received-records'

// What the map and Messages show of the received records, before the server has them.
// The phone cannot check a signature: a record the server refuses leaves the map, and its
// message stays with « Non vérifié ».

/** A row of the roster this phone has: the people and Moyens it can name. */
export interface RosterIdentity {
	userId: string | null
	userName: string
	assetId: string
	assetName: string
	assetTypeIcon?: IconName
	statusColor?: string
	teamName: string | null
}

export interface RecordAuthor {
	userId: string | null
	userName: string | null
	assetId: string | null
	asset: RosterIdentity | null
}

const unique = (ids: readonly (string | null)[]) => [
	...new Set(ids.filter((id): id is string => id !== null)),
]

export function resolveRecordAuthor(
	{ record }: Pick<ReadReceivedRecord, 'record'>,
	roster: readonly RosterIdentity[],
): RecordAuthor {
	const user = resolveSmsShortId(record.userShortId, unique(roster.map((row) => row.userId)))
	const asset = resolveSmsShortId(record.assetShortId, unique(roster.map((row) => row.assetId)))
	const userId = user.ok ? user.id : null
	const assetId = asset.ok ? asset.id : null
	return {
		userId,
		userName: roster.find((row) => row.userId === userId)?.userName ?? null,
		assetId,
		asset: roster.find((row) => row.assetId === assetId) ?? null,
	}
}

/** What the map draws for a Moyen. */
export type MapMoyen = RouterOutputs['position']['listMyOrganizationCurrentAssets'][number]

/**
 * The server's Moyens, each moved to the newest received position that is more recent than
 * its own. A Moyen the server did not give is added, named « Équipier inconnu » when the phone
 * does not know it, in the color of the channel that brought it.
 */
export function withReceivedPositions(
	moyens: readonly MapMoyen[],
	received: readonly ReadReceivedRecord[],
	roster: readonly RosterIdentity[],
	unknownName: string,
): MapMoyen[] {
	const newest = new Map<string, { entry: ReadReceivedRecord; author: RecordAuthor }>()
	for (const entry of received) {
		if (entry.state !== 'kept' || !entry.record.position) continue
		const author = resolveRecordAuthor(entry, roster)
		const key = author.assetId ?? `received:${base64UrlEncode(entry.record.assetShortId)}`
		const kept = newest.get(key)
		if (!kept || kept.entry.record.at < entry.record.at) newest.set(key, { entry, author })
	}
	const result: MapMoyen[] = moyens.map((moyen) => {
		const found = newest.get(moyen.assetId)
		newest.delete(moyen.assetId)
		const position = found?.entry.record.position
		if (!found || !position) return moyen
		if (found.entry.record.at.getTime() <= new Date(moyen.lastCapturedAt).getTime()) return moyen
		return {
			...moyen,
			lat: position.lat,
			lon: position.lon,
			lastCapturedAt: found.entry.record.at.toISOString(),
		}
	})
	for (const [assetId, { entry, author }] of newest) {
		const position = entry.record.position
		if (!position) continue
		result.push({
			assetId,
			assetName: author.asset?.assetName ?? unknownName,
			icon: author.asset?.assetTypeIcon ?? 'User',
			color: author.asset?.statusColor ?? sendChannelColors[entry.channel.kind],
			lat: position.lat,
			lon: position.lon,
			lastCapturedAt: entry.record.at.toISOString(),
			statusCode: null,
			teamName: author.asset?.teamName ?? null,
		})
	}
	return result
}

/** The tab a received message belongs to: « Équipe » for the reader's Team, else « Mon moyen ». */
export function receivedMessageChannel(
	author: RecordAuthor,
	myTeamName: string | null,
	channels: readonly ChannelKind[],
): ChannelKind {
	const team = author.asset?.teamName ?? null
	return channels.includes('team') && team !== null && team === myTeamName ? 'team' : 'asset'
}

export interface ReceivedMessageLabels {
	unknown: string // « Équipier inconnu »
}

/** The received messages of one tab, as timeline bubbles. */
export function receivedMessageItems(
	received: readonly ReadReceivedRecord[],
	roster: readonly RosterIdentity[],
	tab: { channel: ChannelKind; channels: readonly ChannelKind[]; myTeamName: string | null },
	labels: ReceivedMessageLabels,
): TimelineMessage[] {
	return received.flatMap((entry) => {
		const text = entry.record.message
		if (text === null) return []
		const author = resolveRecordAuthor(entry, roster)
		if (receivedMessageChannel(author, tab.myTeamName, tab.channels) !== tab.channel) return []
		const authorName = author.userName ?? labels.unknown
		return [
			{
				kind: 'message' as const,
				id: `received:${entry.key}`,
				text,
				createdAt: entry.record.at,
				urgent: entry.record.sosAttemptShortId !== null,
				senderKind: 'peer' as const,
				authorName,
				authorKey: author.userId ?? `received:${base64UrlEncode(entry.record.userShortId)}`,
				authorImage: null,
				authorContext: author.asset?.assetName ?? null,
				organizationPill: null,
				canReply: false,
				writtenAt: entry.record.at,
				received: { channel: entry.channel.kind, unverified: entry.state === 'unverified' },
			},
		]
	})
}
