import { useQuery } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ICON_COMPONENTS } from '@/components/icon-components'
import { resolveAssetStatusLabel } from '@/lib/asset-status-label'
import { statusChip } from '@/lib/status-badge-style'
import { useTRPC } from '@/lib/trpc'

import type { AssetStatusRow } from '../operation-map-types'
import { useOperationWorkspace } from '../workspace-context'
import { statusSegmentAt } from './phone-replay-scrub'

interface Shown {
	label: string
	color: string | undefined
}

// A Moyen touched during the Rejeu on a phone: its name and its status at the time shown,
// nothing to act on. The statuses through the Operation come once per Moyen from the sheet's own
// read (`assetSheet.statusSegments`); at the live edge, the current status.
export function PhoneReplayMoyen({
	assetId,
	time,
	isLive,
	operationStart,
	onClose,
}: {
	assetId: string
	time: number
	isLive: boolean
	operationStart: number
	onClose: () => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const ws = useOperationWorkspace()
	// Read once when the card opens: the window must not move with the clock, or every second
	// would be a new query.
	const [until] = useState(() => new Date())
	const segments = useQuery({
		...trpc.assetSheet.statusSegments.queryOptions({
			operationId: ws.operationId,
			assetId,
			since: new Date(operationStart),
			until,
		}),
		enabled: !isLive && until.getTime() > operationStart,
	})
	const asset = ws.assets?.find((row) => row.id === assetId)
	if (!asset) return null
	const statuses = ws.statuses ?? []
	const assetType = ws.assetTypes?.find((type) => type.id === asset.assetTypeId)
	const TypeIcon = (assetType && ICON_COMPONENTS[assetType.icon]) ?? ICON_COMPONENTS.Truck

	const shown = isLive
		? fromRow(
				t,
				statuses.find((s) => s.id === asset.statusId),
			)
		: shownAt(t, statuses, statusSegmentAt(segments.data ?? [], time)?.status ?? null)
	const chip = statusChip(
		shown?.color,
		'mt-0.5 inline-block rounded-md px-2 py-0.5 font-medium text-sm',
	)

	return (
		<div
			data-testid="phone-replay-moyen"
			className="flex items-center gap-3 rounded-2xl border bg-card py-2.5 pr-1.5 pl-3 shadow-lg"
		>
			<span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
				<TypeIcon className="size-5" aria-hidden />
			</span>
			<div className="min-w-0 flex-1">
				<div className="truncate font-semibold">{asset.name}</div>
				{shown?.label && (
					<span className={chip.className} style={chip.style}>
						{shown.label}
					</span>
				)}
			</div>
			<button
				type="button"
				onClick={onClose}
				aria-label={t('common.close')}
				className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground"
			>
				<X className="size-5" />
			</button>
		</div>
	)
}

type Translate = (key: string) => string

function fromRow(t: Translate, row: AssetStatusRow | undefined): Shown | null {
	return row ? { label: resolveAssetStatusLabel(t, row), color: row.color } : null
}

// The status a segment names, drawn in its color while the Operation still has it.
function shownAt(
	t: Translate,
	statuses: ReadonlyArray<AssetStatusRow>,
	status: { statusId: string | null; code: string | null; label: string | null } | null,
): Shown | null {
	if (!status) return null
	const row = status.statusId ? statuses.find((s) => s.id === status.statusId) : undefined
	return row ? fromRow(t, row) : { label: resolveAssetStatusLabel(t, status), color: undefined }
}
