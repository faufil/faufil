import {
	type CoordinateReading,
	type ManualPositionSource,
	formatDistanceMeters,
	haversineDistanceMeters,
} from '@faufil/domain'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CircleAlert, CircleCheck, MapPin } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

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
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { useTRPC } from '@/lib/trpc'
import { cn } from '@/lib/utils'

import { CoordinateFormatMenu } from './coordinate-format-menu'
import { CoordinatePreviewMap } from './coordinate-preview-map'
import { PastedSmsLink, pastedSmsHash } from './pasted-sms-link'
import {
	type FormatChoice,
	capturedAtFromClock,
	isOlderThanMap,
	readingsOf,
} from './place-by-coordinates-model'

const SOURCES: ManualPositionSource[] = ['radio', 'sms', 'other']
const pad = (value: number) => String(value).padStart(2, '0')
const clockOf = (at: Date) => `${pad(at.getHours())}:${pad(at.getMinutes())}`
const decimal = (reading: CoordinateReading) =>
	`${reading.lat.toFixed(5)}, ${reading.lon.toFixed(5)}`

export interface PlacedAsset {
	id: string
	name: string
	// The Moyen's position on the map now, if it has one.
	mapPosition?: { lat: number; lon: number; capturedAt: Date }
}

// (screens 10 and 10-bis of docs/design-refs/2322-sms): a position read out
// on the radio or received by SMS, typed in any of six formats. Nothing is sent before « Placer
// le Moyen »; an older position than the map's goes to the trail and the Journal only.
export function PlaceByCoordinatesDialog({
	operationId,
	asset,
	onClose,
}: {
	operationId: string
	asset: PlacedAsset
	onClose: () => void
}) {
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const ids = { text: useId(), clock: useId(), source: useId() }
	const [text, setText] = useState('')
	const [format, setFormat] = useState<FormatChoice>('auto')
	// The reading chosen when the text reads two ways; none until the person picks one.
	const [picked, setPicked] = useState<number | null>(null)
	const [clock, setClock] = useState(() => clockOf(new Date()))
	const [source, setSource] = useState<ManualPositionSource>('radio')
	const label = (key: string, options?: Record<string, string>) =>
		t(`workspace.equipes.byCoordinates.${key}`, options)

	const place = useMutation(
		trpc.position.setManualPosition.mutationOptions({
			onSuccess: ({ outcome }) => {
				void queryClient.invalidateQueries({
					queryKey: trpc.position.listCurrent.queryKey({ operationId }),
				})
				if (outcome === 'history') toast.success(label('savedToJournal'))
				onClose()
			},
		}),
	)

	const parsed = readingsOf(text, format)
	const smsHash = pastedSmsHash(text)
	const readings = parsed.ok ? parsed.readings : []
	const reading = (readings.length === 1 ? readings[0] : readings[picked ?? -1]) ?? null
	const capturedAt = capturedAtFromClock(clock, new Date())
	const current = asset.mapPosition ?? null
	const older = capturedAt !== null && isOlderThanMap(capturedAt, current?.capturedAt)

	function submit() {
		if (!reading || !capturedAt) return
		const { lat, lon } = reading
		place.mutate({ operationId, assetId: asset.id, lat, lon, capturedAt, source })
	}

	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogContent className="sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>{t('workspace.equipes.placeByCoordinates')}</DialogTitle>
					<DialogDescription>{asset.name}</DialogDescription>
				</DialogHeader>
				<form
					className="flex flex-col gap-4"
					onSubmit={(event) => {
						event.preventDefault()
						submit()
					}}
				>
					<div className="flex flex-col gap-1.5">
						<Label htmlFor={ids.text}>{label('coordinates')}</Label>
						<div className="flex flex-col gap-2 sm:flex-row">
							<Input
								id={ids.text}
								className="h-10 flex-1"
								autoComplete="off"
								value={text}
								onChange={(event) => {
									setText(event.target.value)
									setPicked(null)
								}}
							/>
							<CoordinateFormatMenu value={format} onChange={setFormat} />
						</div>
						{smsHash ? (
							<PastedSmsLink hash={smsHash} />
						) : (
							<ReadingStatus parsed={parsed} empty={text.trim() === ''} />
						)}
						{readings.length > 1 && (
							<fieldset className="flex flex-col gap-1">
								<legend className="text-sm font-medium">{label('pickReading')}</legend>
								{readings.map((option, index) => (
									<label
										key={`${option.format}-${index}`}
										className="flex items-center gap-2 text-sm"
									>
										<input
											type="radio"
											name="reading"
											checked={reading === option}
											onChange={() => setPicked(index)}
										/>
										{`${label(`formats.${option.format}`)} : ${decimal(option)}`}
									</label>
								))}
							</fieldset>
						)}
					</div>
					<CoordinatePreviewMap point={reading} current={current} />
					<div className="grid grid-cols-2 gap-3">
						<div className="flex flex-col gap-1.5">
							<Label htmlFor={ids.clock}>{label('capturedAt')}</Label>
							<Input
								id={ids.clock}
								type="time"
								className="h-10"
								value={clock}
								aria-invalid={capturedAt === null}
								onChange={(event) => setClock(event.target.value)}
							/>
							{capturedAt === null && (
								<p className="text-xs text-destructive">{label('invalidTime')}</p>
							)}
						</div>
						<div className="flex flex-col gap-1.5">
							<Label htmlFor={ids.source}>{label('receivedVia')}</Label>
							<Select
								id={ids.source}
								className="h-10"
								value={source}
								onChange={(event) => setSource(event.target.value as ManualPositionSource)}
							>
								{SOURCES.map((value) => (
									<option key={value} value={value}>
										{label(`sources.${value}`)}
									</option>
								))}
							</Select>
						</div>
					</div>
					{reading && current && (
						<p className="flex items-center gap-2 text-sm text-muted-foreground">
							<MapPin className="size-4 shrink-0" aria-hidden="true" />
							{label('distance', {
								distance: formatDistanceMeters(
									haversineDistanceMeters(current, reading),
									i18n.language,
								),
							})}
						</p>
					)}
					{older && (
						<output className="flex items-start gap-2 text-sm font-medium">
							<CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
							{label('older')}
						</output>
					)}
					<DialogFooter>
						<Button type="button" variant="outline" onClick={onClose}>
							{t('common.cancel')}
						</Button>
						<Button type="submit" disabled={!reading || !capturedAt || place.isPending}>
							{label('submit')}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}

// Under the field: the format recognized and the point it gives, or why it is not read.
function ReadingStatus({
	parsed,
	empty,
}: {
	parsed: ReturnType<typeof readingsOf>
	empty: boolean
}) {
	const { t } = useTranslation()
	const label = (key: string, options?: Record<string, string>) =>
		t(`workspace.equipes.byCoordinates.${key}`, options)
	if (empty) return null
	const [only] = parsed.ok ? parsed.readings : []
	const ok = parsed.ok && parsed.readings.length === 1 && only
	const message = ok
		? label('recognized', { format: label(`formats.${only.format}`), position: decimal(only) })
		: parsed.ok
			? null
			: label(parsed.reason === 'outOfRange' ? 'outOfRange' : 'unrecognized')
	if (!message) return null
	const Icon = ok ? CircleCheck : CircleAlert
	return (
		<output
			className={cn('flex items-center gap-1.5 text-sm', ok ? 'text-primary' : 'text-destructive')}
		>
			<Icon className="size-4 shrink-0" aria-hidden="true" />
			{message}
		</output>
	)
}
