import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'

import { ICON_COMPONENTS } from '@/components/icon-components'
import { useNow } from '@/hooks/use-now'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

import type { AssetRowItemProps } from '../asset-row-item'
import type { AssignPickerHandler } from '../assign-picker'
import type { AssetRow } from '../dialogs'
import { useOperationWorkspace } from '../workspace-context'
import {
	type PersonSheetCrew,
	PersonSheetView,
	type PersonSheetViewProps,
} from './person-sheet-view'

type PersonOutput = RouterOutputs['assetSheet']['getPerson']

// No tRPC transformer: a `Date` of an output type is an ISO string in the browser.
const date = (value: Date | string) => new Date(value)

export function readPerson(output: PersonOutput): PersonSheetViewProps['person'] {
	const last = output.lastPosition
	return {
		...output,
		lastPosition: last ? { ...last, capturedAt: date(last.capturedAt) } : null,
		batteryHistory:
			output.batteryHistory?.map((reading) => ({
				...reading,
				capturedAt: date(reading.capturedAt),
			})) ?? null,
	}
}

// The Moyens the person crewed, most recent first, each opening its sheet when Pilotage
// still shows it.
export function readCrews(
	output: PersonOutput,
	assets: AssetRow[],
	assetTypes: AssetRowItemProps['asset']['assetTypes'],
	onOpenAsset: (assetId: string) => void,
): PersonSheetCrew[] | null {
	return (
		output.assets?.map((crew) => {
			const asset = assets.find((candidate) => candidate.id === crew.assetId)
			const type = asset && assetTypes.find((candidate) => candidate.id === asset.assetTypeId)
			return {
				assetId: crew.assetId,
				name: crew.assetName,
				icon: (type && ICON_COMPONENTS[type.icon]) ?? ICON_COMPONENTS.Truck,
				startedAt: date(crew.startedAt),
				endedAt: crew.endedAt ? date(crew.endedAt) : null,
				onOpen: asset ? () => onOpenAsset(asset.id) : null,
			}
		}) ?? null
	)
}

// `equipes?asset=<id>&person=<userId>`: the person's sheet, read from
// `assetSheet.getPerson`. Someone no longer in the Operation sends back to the Moyen's sheet.
export function PersonSheet({
	operationId,
	userId,
	rowProps,
	assets,
	onOpenAsset,
	onLeave,
	changeAsset,
}: {
	operationId: string
	userId: string
	// The Moyen the sheet was opened from.
	rowProps: AssetRowItemProps
	assets: AssetRow[]
	onOpenAsset: (assetId: string) => void
	onLeave: () => void
	changeAsset: AssignPickerHandler | null
}) {
	const trpc = useTRPC()
	const ws = useOperationWorkspace()
	const now = new Date(useNow(15_000))
	const titleRef = useRef<HTMLHeadingElement>(null)
	const query = useQuery(trpc.assetSheet.getPerson.queryOptions({ operationId, userId }))
	const member = ws.members?.find((candidate) => candidate.userId === userId)
	const left = query.isError || (ws.members !== undefined && !member)
	const loaded = !!query.data && !left

	// biome-ignore lint/correctness/useExhaustiveDependencies: onLeave is rebuilt every render.
	useEffect(() => {
		if (left) onLeave()
	}, [left])
	useEffect(() => {
		if (loaded) titleRef.current?.focus()
	}, [loaded])

	if (!query.data || left) {
		return <div className="absolute inset-0 bg-background" data-testid="person-sheet" />
	}
	const { row, assetTypes } = rowProps.asset
	return (
		<PersonSheetView
			now={now}
			person={readPerson(query.data)}
			image={member?.userImage ?? null}
			backLabel={row.name}
			onBack={() => onOpenAsset(row.id)}
			crews={readCrews(query.data, assets, assetTypes, onOpenAsset)}
			onViewPositions={rowProps.handlers.onViewDebugPositions}
			changeAsset={changeAsset}
			titleRef={titleRef}
		/>
	)
}
