import {
	type OperationPerimeter,
	computeMapFraming,
	perimeterSuggestionFromFraming,
} from '@faufil/domain'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useBlocker } from '@tanstack/react-router'
import { LocateFixed, WandSparkles } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FormField } from '@/components/form-field'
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
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { loadLastViewedFraming } from '@/lib/map-preferences'
import {
	type PerimeterDraft,
	insetPerimeter,
	parsePerimeterDraft,
	roundPerimeter,
	sameDraft,
	toPerimeterDraft,
} from '@/lib/perimeter-draft'
import { useTRPC } from '@/lib/trpc'

import { DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM } from './default-map-center'
import type { OperationRow } from './dialogs'
import { type InitialMapFraming, resolveInitialMapFraming } from './initial-map-framing'
import { PerimeterMapEditor } from './perimeter-map-editor'
import { PERIMETER_FIELDS, PerimeterValues } from './perimeter-values'

function readLastViewed(operationId: string) {
	try {
		return loadLastViewedFraming(window.localStorage, operationId)
	} catch {
		return null
	}
}

// The Moyens and POI with a position: what « Proposer un cadre » frames
// and where the map opens when there is no Périmètre yet.
function useOperationPoints(operationId: string) {
	const trpc = useTRPC()
	const positions = useQuery(trpc.position.listCurrent.queryOptions({ operationId }))
	const pois = useQuery(trpc.poi.list.queryOptions({ operationId }))
	const points = useMemo(
		() => [
			...(positions.data ?? []).map((position) => ({ lat: position.lat, lon: position.lon })),
			...(pois.data ?? []).flatMap((poi) =>
				poi.lat !== null && poi.lon !== null ? [{ lat: poi.lat, lon: poi.lon }] : [],
			),
		],
		[positions.data, pois.data],
	)
	return { points, pending: positions.isPending || pois.isPending }
}

// The Périmètre of Paramètres › Zone et itinéraires: a map with the
// frame, its handles and its size, and the four coordinates behind « Coordonnées ». The
// map, the fields and « Proposer un cadre » only change the draft; « Enregistrer » saves
// it, « Annuler » goes back to the saved frame. Editable by an Operation Admin only, like
// the server (`requireOperationAdmin`), while the Opération is not closed.
export function PerimeterCard({
	operation,
	editable,
	notice,
}: {
	operation: OperationRow
	editable: boolean
	// Why the frame can't be changed, when it can't.
	notice: string | null
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const updateOperation = useMutation(
		trpc.operation.update.mutationOptions({
			onSuccess: () =>
				queryClient.invalidateQueries({
					queryKey: trpc.operation.get.queryKey({ id: operation.id }),
				}),
		}),
	)

	const saved = operation.perimeter
	const { draft, setDraft, parsed, dirty, shownPerimeter, reset } = usePerimeterDraft(saved)
	const [coordinatesOpen, setCoordinatesOpen] = useState(false)
	const [removeOpen, setRemoveOpen] = useState(false)
	const [view, setView] = useState<OperationPerimeter | null>(null)

	const { points, pending } = useOperationPoints(operation.id)
	const suggestion = perimeterSuggestionFromFraming(computeMapFraming(points))
	const proposal = suggestion ?? (view ? insetPerimeter(view) : null)
	const framing = useInitialFraming(operation.id, saved, points, pending)

	const blocker = useBlocker({
		shouldBlockFn: () => dirty,
		enableBeforeUnload: () => dirty,
		withResolver: true,
	})

	function save() {
		if (parsed.kind !== 'valid') return
		updateOperation.mutate({ id: operation.id, perimeter: parsed.perimeter })
	}

	function remove() {
		updateOperation.mutate(
			{ id: operation.id, perimeter: null },
			{ onSuccess: () => setRemoveOpen(false) },
		)
	}

	const busy = updateOperation.isPending
	return (
		<Card className="gap-0 overflow-hidden py-0">
			{framing ? (
				<PerimeterMapEditor
					perimeter={shownPerimeter}
					framing={framing}
					fallbackCenter={{ ...DEFAULT_MAP_CENTER, zoom: DEFAULT_MAP_ZOOM }}
					editable={editable}
					onChange={(next) => setDraft(toPerimeterDraft(next))}
					onViewChange={setView}
				/>
			) : (
				<div className="h-[26rem] w-full bg-muted" />
			)}
			{coordinatesOpen && editable && (
				<PerimeterFields draft={draft} disabled={busy} onChange={setDraft} />
			)}
			{coordinatesOpen && !editable && <PerimeterValues draft={draft} />}
			{parsed.kind === 'invalid' && (
				<p className="px-4 pt-3 text-sm text-destructive" role="alert">
					{t(`workspace.parametres.perimeterError.${parsed.error}`)}
				</p>
			)}
			{notice && <p className="px-4 pt-3 text-xs text-muted-foreground">{notice}</p>}
			<PerimeterToolbar
				editable={editable}
				busy={busy}
				saved={!!saved}
				dirty={dirty}
				canSave={parsed.kind === 'valid'}
				coordinatesOpen={coordinatesOpen}
				onPropose={proposal ? () => setDraft(toPerimeterDraft(roundPerimeter(proposal))) : null}
				onToggleCoordinates={() => setCoordinatesOpen((open) => !open)}
				onRemove={() => setRemoveOpen(true)}
				onCancel={reset}
				onSave={save}
			/>
			<RemovePerimeterDialog
				open={removeOpen}
				onOpenChange={setRemoveOpen}
				pending={busy}
				onConfirm={remove}
			/>
			<LeavePerimeterDialog
				open={blocker.status === 'blocked'}
				onStay={() => blocker.reset?.()}
				onLeave={() => blocker.proceed?.()}
			/>
		</Card>
	)
}

// The draft and what follows from it. A refetch hands a new object with the same values:
// only a different saved frame (our own save, another Admin's) resets the draft.
function usePerimeterDraft(saved: OperationPerimeter | null | undefined) {
	const savedDraft = toPerimeterDraft(saved)
	const savedKey = `${savedDraft.west},${savedDraft.south},${savedDraft.east},${savedDraft.north}`
	const [draft, setDraft] = useState<PerimeterDraft>(savedDraft)
	// biome-ignore lint/correctness/useExhaustiveDependencies: keyed on the values, not the object
	useEffect(() => setDraft(toPerimeterDraft(saved)), [savedKey])

	const parsed = parsePerimeterDraft(draft)
	// While a field holds something unreadable, the map keeps the last frame it could draw.
	const lastShown = useRef<OperationPerimeter | null>(saved ?? null)
	if (parsed.kind === 'valid') lastShown.current = parsed.perimeter
	if (parsed.kind === 'empty') lastShown.current = null
	return {
		draft,
		setDraft,
		parsed,
		dirty: !sameDraft(draft, savedDraft),
		shownPerimeter: lastShown.current,
		reset: () => setDraft(savedDraft),
	}
}

// Where the map opens, decided once the Moyens and POI are known (or failed to load).
function useInitialFraming(
	operationId: string,
	saved: OperationPerimeter | null | undefined,
	points: { lat: number; lon: number }[],
	pending: boolean,
): InitialMapFraming | null {
	const [framing, setFraming] = useState<InitialMapFraming | null>(null)
	useEffect(() => {
		if (pending || framing) return
		setFraming(
			resolveInitialMapFraming({
				perimeter: saved,
				points,
				lastViewed: readLastViewed(operationId),
			}),
		)
	}, [pending, framing, saved, points, operationId])
	return framing
}

function PerimeterToolbar({
	editable,
	busy,
	saved,
	dirty,
	canSave,
	coordinatesOpen,
	onPropose,
	onToggleCoordinates,
	onRemove,
	onCancel,
	onSave,
}: {
	editable: boolean
	busy: boolean
	saved: boolean
	dirty: boolean
	canSave: boolean
	coordinatesOpen: boolean
	// Null when there is nothing to frame and the map isn't shown yet.
	onPropose: (() => void) | null
	onToggleCoordinates: () => void
	onRemove: () => void
	onCancel: () => void
	onSave: () => void
}) {
	const { t } = useTranslation()
	return (
		<div className="flex flex-wrap items-center gap-2 p-4">
			{editable && (
				<Button
					type="button"
					variant="outline"
					disabled={busy || !onPropose}
					onClick={() => onPropose?.()}
				>
					<WandSparkles aria-hidden="true" />
					{t('workspace.parametres.perimeterPropose')}
				</Button>
			)}
			<Button
				type="button"
				variant="outline"
				aria-expanded={coordinatesOpen}
				onClick={onToggleCoordinates}
			>
				<LocateFixed aria-hidden="true" />
				{t('workspace.parametres.perimeterCoordinates')}
			</Button>
			{editable && saved && (
				<Button
					type="button"
					variant="ghost"
					className="text-destructive hover:text-destructive"
					disabled={busy}
					onClick={onRemove}
				>
					{t('workspace.parametres.perimeterRemove')}
				</Button>
			)}
			{editable && (
				<div className="ml-auto flex items-center gap-2">
					{dirty && (
						<span className="text-sm text-muted-foreground">
							{t('workspace.parametres.perimeterModified')}
						</span>
					)}
					<Button type="button" variant="outline" disabled={!dirty || busy} onClick={onCancel}>
						{t('common.cancel')}
					</Button>
					<Button type="button" disabled={!dirty || busy || !canSave} onClick={onSave}>
						{t('workspace.parametres.perimeterSave')}
					</Button>
				</div>
			)}
		</div>
	)
}

function PerimeterFields({
	draft,
	disabled,
	onChange,
}: {
	draft: PerimeterDraft
	disabled: boolean
	onChange: (draft: PerimeterDraft) => void
}) {
	const { t } = useTranslation()
	return (
		<div className="grid grid-cols-2 gap-3 border-b px-4 py-3 sm:grid-cols-4">
			{PERIMETER_FIELDS.map(([field, labelKey]) => (
				<FormField
					key={field}
					id={`perimeter-${field}`}
					label={t(`workspace.parametres.${labelKey}`)}
				>
					<Input
						id={`perimeter-${field}`}
						type="number"
						step="0.0001"
						value={draft[field]}
						disabled={disabled}
						onChange={(event) => onChange({ ...draft, [field]: event.target.value })}
					/>
				</FormField>
			))}
		</div>
	)
}

function RemovePerimeterDialog({
	open,
	onOpenChange,
	pending,
	onConfirm,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	pending: boolean
	onConfirm: () => void
}) {
	const { t } = useTranslation()
	return (
		<AlertDialog open={open} onOpenChange={onOpenChange}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>
						{t('workspace.parametres.perimeterRemoveConfirmTitle')}
					</AlertDialogTitle>
					<AlertDialogDescription>
						{t('workspace.parametres.perimeterRemoveConfirmDescription')}
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
					<AlertDialogAction
						className={buttonVariants({ variant: 'destructive' })}
						disabled={pending}
						onClick={(event) => {
							event.preventDefault()
							if (!pending) onConfirm()
						}}
					>
						{t('workspace.parametres.perimeterRemove')}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}

function LeavePerimeterDialog({
	open,
	onStay,
	onLeave,
}: {
	open: boolean
	onStay: () => void
	onLeave: () => void
}) {
	const { t } = useTranslation()
	return (
		<AlertDialog open={open} onOpenChange={(next) => !next && onStay()}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{t('workspace.parametres.perimeterLeaveTitle')}</AlertDialogTitle>
					<AlertDialogDescription>
						{t('workspace.parametres.perimeterLeaveDescription')}
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>{t('workspace.parametres.perimeterLeaveStay')}</AlertDialogCancel>
					<AlertDialogAction
						className={buttonVariants({ variant: 'destructive' })}
						onClick={onLeave}
					>
						{t('workspace.parametres.perimeterLeaveConfirm')}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}
