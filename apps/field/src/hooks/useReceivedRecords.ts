import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'

import type { ChannelKind } from '../lib/message-channels'
import type { TimelineMessage } from '../lib/message-timeline'
import { readPoiOutbox } from '../lib/poi-outbox-store'
import { queueRecordsDeposit } from '../lib/received-records/deposit'
import {
	type MapMoyen,
	type RosterIdentity,
	receivedMessageItems,
	withReceivedPositions,
} from '../lib/received-records/received-record-view'
import {
	type ReadReceivedRecord,
	forgetOperationRecords,
	hasWaitingRecords,
	readReceivedRecords,
} from '../lib/received-records/received-records'
import {
	loadReceivedRecords,
	readReceivedRecordsStore,
	subscribeReceivedRecords,
	updateReceivedRecords,
} from '../lib/received-records/received-records-store'
import { rememberRosterForReceivedRecords } from '../lib/received-records/received-sos'
import { useTRPC } from '../lib/trpc'

// The records received from teammates for this Operation, as the map and Messages read
// them, with the roster that names their authors. Also: a closed Operation forgets its
// records, and records still waiting always have a deposit queued.
export function useReceivedRecords(operationId: string): {
	received: ReadReceivedRecord[]
	roster: RosterIdentity[]
} {
	const trpc = useTRPC()
	const stored = useSyncExternalStore(subscribeReceivedRecords, readReceivedRecordsStore)
	const { data: rows } = useQuery(
		trpc.assignment.listMyOrganizationRoster.queryOptions({ operationId }),
	)
	const { data: operation } = useQuery(trpc.operation.get.queryOptions({ id: operationId }))
	const closed = operation?.status === 'CLOSED'

	useEffect(() => {
		void loadReceivedRecords()
	}, [])

	const roster = useMemo(() => rows ?? [], [rows])
	useEffect(() => rememberRosterForReceivedRecords(roster), [roster])

	useEffect(() => {
		if (closed) {
			void updateReceivedRecords((current) => ({
				records: forgetOperationRecords(current, operationId),
				result: undefined,
			}))
			return
		}
		// A refused deposit counts too: it waits in « Envois » to be retried, not queued again.
		const queued = readPoiOutbox().some(
			(entry) => entry.kind === 'records-deposit' && entry.operationId === operationId,
		)
		if (!queued && hasWaitingRecords(stored, operationId)) {
			void queueRecordsDeposit(operationId, hasWaitingRecords(stored, operationId, true))
		}
	}, [closed, stored, operationId])

	const received = useMemo(
		() => readReceivedRecords(stored.filter((entry) => entry.operationId === operationId)),
		[stored, operationId],
	)
	return { received, roster }
}

// The received messages of the open tab, as bubbles.
export function useReceivedMessageItems(
	operationId: string,
	channel: ChannelKind,
	channels: readonly ChannelKind[],
	selfId: string | undefined,
): TimelineMessage[] {
	const { t } = useTranslation()
	const { received, roster } = useReceivedRecords(operationId)
	const myTeamName = roster.find((row) => row.userId === selfId)?.teamName ?? null
	return useMemo(
		() =>
			receivedMessageItems(
				received,
				roster,
				{ channel, channels, myTeamName },
				{ unknown: t('field.receivedRecords.unknownTeammate') },
			),
		[received, roster, channel, channels, myTeamName, t],
	)
}

// The map's Moyens, each at the newest position the server or a received record gives.
export function useMoyensWithReceived(
	operationId: string,
	serverMoyens: readonly MapMoyen[] | undefined,
): MapMoyen[] | undefined {
	const { t } = useTranslation()
	const { received, roster } = useReceivedRecords(operationId)
	return useMemo(() => {
		const unknown = t('field.receivedRecords.unknownTeammate')
		return serverMoyens && withReceivedPositions(serverMoyens, received, roster, unknown)
	}, [serverMoyens, received, roster, t])
}
