import { useQuery } from '@tanstack/react-query'
import type { TFunction } from 'i18next'

import { formatClockTime } from '@/lib/operation-planned-end'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

export type SmsReceiptRow = RouterOutputs['sms']['receipts'][number]

/** When the server got it by SMS, and through whose phone or `/sms` page. */
export interface SmsVia {
	receivedAt: Date
	viaName: string | null
}

// (screen 31 of docs/design-refs/2322-sms): what came by SMS in the
// Operation. A few rows at most; they change when someone deposits or confirms a record.
export function useSmsReceipts(operationId: string): SmsReceiptRow[] {
	const trpc = useTRPC()
	const { data } = useQuery({
		...trpc.sms.receipts.queryOptions({ operationId }),
		staleTime: 30_000,
		refetchInterval: 60_000,
	})
	return data ?? []
}

const via = (row: SmsReceiptRow | undefined): SmsVia | null =>
	row ? { receivedAt: new Date(row.receivedAt), viaName: row.viaName } : null

/** The record that put the Moyen where it is now, if it came by SMS. */
export function positionViaSms(
	receipts: SmsReceiptRow[],
	assetId: string,
	capturedAt: Date,
): SmsVia | null {
	return via(
		receipts.find(
			(row) =>
				row.assetId === assetId &&
				row.positionOutcome === 'current' &&
				Date.parse(row.capturedAt) === capturedAt.getTime(),
		),
	)
}

export function messageViaSms(receipts: SmsReceiptRow[], messageId: string): SmsVia | null {
	return via(receipts.find((row) => row.messageId === messageId))
}

export function alertViaSms(receipts: SmsReceiptRow[], alertId: string): SmsVia | null {
	return via(receipts.find((row) => row.alertId === alertId))
}

/** « reçue par SMS à 15:14, via Alix Roche ». */
export function smsViaText(t: TFunction, lang: string, sms: SmsVia): string {
	const time = formatClockTime(sms.receivedAt, lang)
	return sms.viaName
		? t('smsLink.via', { time, name: sms.viaName })
		: t('smsLink.viaNoName', { time })
}
