import { Plus, X } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CreatePoiTypeDialog, CreateZoneTypeDialog } from '@/components/type-dialogs'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

import type { PoiPanelProps } from '../poi-panel'
import type { PoiPanelData } from '../use-poi-panel-data'
import { useOperationWorkspace } from '../workspace-context'
import { PoiTile, ZoneTile } from './phone-poi-row'

type Kind = 'point' | 'zone'

// « Ajouter » on a phone. A point: a pin marks the middle of the visible map,
// the map moves under it, then the type, the name and « Ajouter ici ». A Zone: its type, then
// « Dessiner »: the panel goes down and a bar over the map offers « Annuler » and « Terminer »
// (phone-map-drawing.tsx). The Zone gets its name in the creation dialog, as on the desktop.
export function PhonePoiAdd({
	data,
	poiTypes,
	zoneTypes,
	operationId,
	canManage,
	drawModeActive,
	onStartZoneDraw,
	onClose,
}: PoiPanelProps & { data: PoiPanelData; onClose: () => void }) {
	const { t } = useTranslation()
	const { phoneSheet, poiPlacement } = useOperationWorkspace()
	const [kind, setKind] = useState<Kind>('point')
	const types = kind === 'point' ? poiTypes : zoneTypes
	const [chosen, setChosen] = useState<string | null>(null)
	const typeId = chosen ?? types[0]?.id ?? null
	const [name, setName] = useState('')
	const [creatingType, setCreatingType] = useState(false)

	const { setPlacing } = poiPlacement
	useEffect(() => {
		setPlacing(kind === 'point')
		return () => setPlacing(false)
	}, [kind, setPlacing])
	useEndWithDrawing(drawModeActive, () => {
		phoneSheet.setSheetHeight('medium')
		onClose()
	})

	function submit() {
		if (!typeId) return
		if (kind === 'point') return data.placePoint(typeId, name, onClose)
		phoneSheet.setSheetHeight('low')
		onStartZoneDraw(typeId)
	}

	const title = t(kind === 'point' ? 'workspace.phone.poi.addPoint' : 'workspace.phone.poi.addZone')
	return (
		<div className="flex h-full flex-col">
			<div className="flex shrink-0 items-center gap-1 px-4 pb-2">
				<h3 className="mr-auto text-xl font-semibold">{title}</h3>
				{/* While drawing, « Annuler » is on the bar over the map: it also clears the shape. */}
				{!drawModeActive && (
					<Button
						variant="ghost"
						size="icon"
						className="size-11"
						aria-label={t('common.close')}
						onClick={onClose}
					>
						<X />
					</Button>
				)}
			</div>
			{drawModeActive ? (
				<p className="px-4 text-base text-muted-foreground">{t('workspace.phone.poi.drawHint')}</p>
			) : (
				<>
					<div className="flex-1 overflow-y-auto px-4 pb-4">
						<div className="mb-3 grid grid-cols-2 gap-1 rounded-lg border p-0.5">
							{(['point', 'zone'] as const).map((option) => (
								<button
									key={option}
									type="button"
									aria-pressed={kind === option}
									onClick={() => {
										setKind(option)
										setChosen(null)
									}}
									className={cn(
										'h-10 rounded-md text-base font-medium',
										kind === option
											? 'bg-primary text-primary-foreground'
											: 'text-muted-foreground',
									)}
								>
									{t(`workspace.poi.${option}`)}
								</button>
							))}
						</div>
						<p className="mb-3 text-base text-muted-foreground">
							{t(
								kind === 'point' ? 'workspace.phone.poi.placeHint' : 'workspace.phone.poi.zoneHint',
							)}
						</p>
						<div className="grid grid-cols-4 gap-2">
							{types.map((type) => (
								<TypeTile
									key={type.id}
									selected={type.id === typeId}
									label={type.name}
									onSelect={() => setChosen(type.id)}
								>
									{kind === 'point' ? (
										<PoiTile poiType={poiTypes.find((poiType) => poiType.id === type.id)} />
									) : (
										<ZoneTile zoneType={zoneTypes.find((zoneType) => zoneType.id === type.id)} />
									)}
								</TypeTile>
							))}
							{canManage && (
								<TypeTile
									selected={false}
									label={t('workspace.phone.poi.newType')}
									onSelect={() => setCreatingType(true)}
								>
									<span className="flex size-10 items-center justify-center rounded-lg border border-dashed">
										<Plus className="size-5" />
									</span>
								</TypeTile>
							)}
						</div>
						{kind === 'point' && (
							<label
								htmlFor="phone-poi-name"
								className="mt-4 flex flex-col gap-1.5 text-base font-medium"
							>
								{t('workspace.poi.name')}
								<Input
									id="phone-poi-name"
									value={name}
									onChange={(event) => setName(event.target.value)}
									placeholder={t('workspace.poi.newPointName')}
									className="h-11 text-base"
								/>
							</label>
						)}
					</div>
					<div className="shrink-0 border-t p-4">
						<Button
							className="h-12 w-full text-base"
							disabled={!typeId || !canManage || data.placing}
							onClick={submit}
						>
							{t(kind === 'point' ? 'workspace.phone.poi.addHere' : 'workspace.phone.poi.draw')}
						</Button>
					</div>
				</>
			)}
			<CreatePoiTypeDialog
				operationId={operationId}
				existingCount={poiTypes.length}
				disabled={!canManage}
				open={creatingType && kind === 'point'}
				onOpenChange={setCreatingType}
				onCreated={(created) => setChosen(created.id)}
			/>
			<CreateZoneTypeDialog
				operationId={operationId}
				disabled={!canManage}
				open={creatingType && kind === 'zone'}
				onOpenChange={setCreatingType}
				onCreated={(created) => setChosen(created.id)}
			/>
		</div>
	)
}

/** Once a Zone's drawing started here, its end (finished or abandoned) ends the adding. */
function useEndWithDrawing(drawing: boolean, onEnd: () => void) {
	const started = useRef(false)
	const end = useRef(onEnd)
	end.current = onEnd
	useEffect(() => {
		if (drawing) started.current = true
		else if (started.current) end.current()
	}, [drawing])
}

function TypeTile({
	selected,
	label,
	onSelect,
	children,
}: {
	selected: boolean
	label: string
	onSelect: () => void
	children: ReactNode
}) {
	return (
		<button
			type="button"
			aria-pressed={selected}
			onClick={onSelect}
			className={cn(
				'flex min-h-24 flex-col items-center justify-center gap-1.5 rounded-xl border-2 px-1 py-2 text-center text-sm',
				selected ? 'border-primary bg-primary/10' : 'border-transparent bg-muted/60',
			)}
		>
			{children}
			<span className="line-clamp-2">{label}</span>
		</button>
	)
}
