import type { AssetStatusCode } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import type { DispatchProgress } from '@/lib/dispatch-progress'
import { cn } from '@/lib/utils'

// Widths shared by the column headers and the rows.
// Narrower than the mockup's: its panel is 356 px wide, this one 340 px.
export const MESSAGES_COLUMN = 'w-[26px] shrink-0'
export const ETA_COLUMN = 'w-11 shrink-0 whitespace-nowrap text-right'
export const CONTACT_COLUMN = 'w-11 shrink-0 whitespace-nowrap text-right'
export const STATUS_COLUMN = 'w-[68px] shrink-0 truncate text-right'

// Which optional columns of the compact view take room. Messages and ETA are
// empty on most rows: when no visible row needs one, it gives its width back to the names.
export interface CompactColumns {
	messages: boolean
	eta: boolean
}

export const ALL_COMPACT_COLUMNS: CompactColumns = { messages: true, eta: true }

// The ETA the compact row shows: En route, on a computed route only.
export function compactEtaSeconds(
	statusCode: AssetStatusCode | null | undefined,
	dispatch: DispatchProgress | null | undefined,
): number | null {
	if (statusCode !== 'en_route' || !dispatch || dispatch.approximate) return null
	return dispatch.durationSeconds ?? null
}

export function compactColumnsFor(
	assets: Array<{ id: string; statusCode: AssetStatusCode | null | undefined }>,
	dispatchByAsset: Map<string, DispatchProgress | null>,
	unreadByAsset: Map<string, number>,
): CompactColumns {
	return {
		messages: assets.some((asset) => (unreadByAsset.get(asset.id) ?? 0) > 0),
		eta: assets.some(
			(asset) => compactEtaSeconds(asset.statusCode, dispatchByAsset.get(asset.id)) != null,
		),
	}
}

// Unread count of each Moyen's own fil, from `message.threads`.
export function unreadCountByAsset(
	threads: Array<{ targetType: string; targetAssetId: string | null; unreadCount: number }>,
): Map<string, number> {
	const byAsset = new Map<string, number>()
	for (const thread of threads) {
		if (thread.targetType === 'asset' && thread.targetAssetId && thread.unreadCount > 0) {
			byAsset.set(thread.targetAssetId, thread.unreadCount)
		}
	}
	return byAsset
}

// A long name is cut in the middle: the head shrinks to « Patr… », the tail keeps the last
// word (« Romeyer »), which is what tells apart the Moyens of one Équipe.
export function splitNameForMiddleCut(name: string): { head: string; tail: string } {
	const trimmed = name.trim()
	const lastSpace = trimmed.lastIndexOf(' ')
	if (lastSpace > 0) {
		return { head: trimmed.slice(0, lastSpace + 1), tail: trimmed.slice(lastSpace + 1) }
	}
	// One long word: keep its last characters.
	const tailLength = Math.min(6, Math.floor(trimmed.length / 2))
	return {
		head: trimmed.slice(0, trimmed.length - tailLength),
		tail: trimmed.slice(trimmed.length - tailLength),
	}
}

// The middle-cut name: the full name stays in the tooltip and in the checkbox's label.
export function CompactName({ name }: { name: string }) {
	const { head, tail } = splitNameForMiddleCut(name)
	return (
		<span data-testid="compact-name" className="flex min-w-0 text-[13px]" title={name}>
			{/* `pre`: the head's trailing space survives when nothing is cut. */}
			<span className="min-w-[4ch] shrink-[1000] overflow-hidden text-ellipsis whitespace-pre">
				{head}
			</span>
			<span data-testid="compact-name-tail" className="min-w-0 truncate">
				{tail}
			</span>
		</span>
	)
}

export function CompactColumnsHeader({ columns }: { columns: CompactColumns }) {
	const { t } = useTranslation()
	return (
		<div
			data-testid="compact-header"
			className="flex items-center gap-1.5 px-1.5 text-[11px] text-muted-foreground"
		>
			{/* Over the status band, so « Moyen » lines up with the names. */}
			<span className="w-1 shrink-0" />
			<span className="min-w-0 flex-1">{t('workspace.compact.asset')}</span>
			{columns.messages && (
				<span data-testid="compact-header-messages" className={MESSAGES_COLUMN} />
			)}
			{columns.eta && (
				<span data-testid="compact-header-eta" className={ETA_COLUMN}>
					{t('workspace.compact.eta')}
				</span>
			)}
			<span className={CONTACT_COLUMN}>{t('workspace.compact.contact')}</span>
			<span className={STATUS_COLUMN}>{t('workspace.compact.status')}</span>
		</div>
	)
}

// The unread count of the Moyen's own fil, in primary (red stays for SOS and Alertes).
export function MessagesCell({ count }: { count: number }) {
	const { t } = useTranslation()
	return (
		<span data-testid="compact-messages" className={cn(MESSAGES_COLUMN, 'flex justify-end')}>
			{count > 0 && (
				<span
					title={t('workspace.compact.unread', { count })}
					className="flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 font-semibold text-[10px] text-primary-foreground leading-none"
				>
					{count}
				</span>
			)}
		</span>
	)
}
