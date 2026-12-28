import { soloDurationMinutesSchema } from '@faufil/domain'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FormField } from '@/components/form-field'
import { MutationErrorText } from '@/components/mutation-error-text'
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { type MoyenAlarm, alarmsByAsset } from '@/lib/moyen-alarm'
import { useTRPC } from '@/lib/trpc'

import type { SoloOutingRow } from './alert-presentation'

const DEFAULT_PLANNED_DURATION_MINUTES = 120
const SOLO_OUTINGS_REFRESH_MS = 30_000

interface SoloOutingControls {
	outingByAsset: Map<string, SoloOutingRow>
	// The open alarm (SOS, Check-in manqué, Signal perdu) of each Moyen that has one.
	alarmByAsset: Map<string, MoyenAlarm>
	onStart: ((assetId: string) => void) | null
	onEnd: ((assetId: string) => void) | null
	dialogs: ReactNode
}

// The active Sorties of the Operation plus the start/end gestures a manager has on a
// Moyen. `onStart` is null unless the Operation allows Sorties en solo; both are null
// for someone who cannot manage (the register itself is refused to them).
export function useSoloOutingControls({
	operationId,
	canManage,
	soloOutingEnabled,
	assetName,
}: {
	operationId: string
	canManage: boolean
	soloOutingEnabled: boolean
	assetName: (assetId: string) => string
}): SoloOutingControls {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const listKey = trpc.soloOuting.listActive.queryKey({ operationId })
	// Polled: no realtime event carries a Sortie yet; an Alerte change also refreshes it.
	const { data } = useQuery({
		...trpc.soloOuting.listActive.queryOptions({ operationId }),
		enabled: canManage,
		refetchInterval: SOLO_OUTINGS_REFRESH_MS,
	})
	const outingByAsset = useMemo(
		() => new Map((data ?? []).map((outing) => [outing.assetId, outing])),
		[data],
	)
	// Shares the Alerte banner's query (same key): a cache hit once the banner has loaded.
	const { data: alerts } = useQuery({
		...trpc.alert.listForOperation.queryOptions({ operationId }),
		enabled: canManage,
	})
	const alarmByAsset = useMemo(() => alarmsByAsset(alerts ?? []), [alerts])

	const [startingAssetId, setStartingAssetId] = useState<string | null>(null)
	const [endingAssetId, setEndingAssetId] = useState<string | null>(null)
	const [duration, setDuration] = useState(String(DEFAULT_PLANNED_DURATION_MINUTES))

	const refresh = () => queryClient.invalidateQueries({ queryKey: listKey })
	const start = useMutation(
		trpc.soloOuting.start.mutationOptions({
			onSuccess: () => {
				setStartingAssetId(null)
				return refresh()
			},
		}),
	)
	const end = useMutation(
		trpc.soloOuting.end.mutationOptions({
			onSuccess: () => {
				setEndingAssetId(null)
				return refresh()
			},
		}),
	)

	const parsedDuration = soloDurationMinutesSchema.safeParse(Number(duration))
	const endingOuting = endingAssetId ? outingByAsset.get(endingAssetId) : undefined

	const dialogs = (
		<>
			<Dialog
				open={startingAssetId !== null}
				onOpenChange={(open) => !open && setStartingAssetId(null)}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>{t('workspace.soloOuting.startTitle')}</DialogTitle>
						<DialogDescription>
							{t('workspace.soloOuting.startDescription', {
								name: startingAssetId ? assetName(startingAssetId) : '',
							})}
						</DialogDescription>
					</DialogHeader>
					<FormField id="solo-outing-duration" label={t('workspace.soloOuting.durationLabel')}>
						<Input
							id="solo-outing-duration"
							type="number"
							min={1}
							max={1440}
							value={duration}
							onChange={(event) => setDuration(event.target.value)}
						/>
					</FormField>
					<MutationErrorText error={start.error} />
					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => setStartingAssetId(null)}>
							{t('common.cancel')}
						</Button>
						<Button
							type="button"
							disabled={!parsedDuration.success || start.isPending}
							onClick={() => {
								if (!startingAssetId || !parsedDuration.success) return
								start.mutate({
									operationId,
									assetId: startingAssetId,
									plannedDurationMinutes: parsedDuration.data,
								})
							}}
						>
							{t('workspace.soloOuting.start')}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
			<AlertDialog
				open={endingOuting !== undefined}
				onOpenChange={(open) => !open && setEndingAssetId(null)}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>{t('workspace.soloOuting.endTitle')}</AlertDialogTitle>
						<AlertDialogDescription>
							{t('workspace.soloOuting.endDescription', {
								name: endingAssetId ? assetName(endingAssetId) : '',
							})}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<MutationErrorText error={end.error} />
					<AlertDialogFooter>
						<AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
						<AlertDialogAction
							disabled={end.isPending}
							onClick={(event) => {
								event.preventDefault()
								if (endingOuting && !end.isPending) end.mutate({ id: endingOuting.id })
							}}
						>
							{t('workspace.soloOuting.end')}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	)

	return {
		outingByAsset,
		alarmByAsset,
		onStart:
			canManage && soloOutingEnabled
				? (assetId) => {
						start.reset()
						setDuration(String(DEFAULT_PLANNED_DURATION_MINUTES))
						setStartingAssetId(assetId)
					}
				: null,
		onEnd: canManage
			? (assetId) => {
					end.reset()
					setEndingAssetId(assetId)
				}
			: null,
		dialogs,
	}
}
