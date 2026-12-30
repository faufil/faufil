import { Copy, Crosshair } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { useNow } from '../asset-row-secondary-line'
import { BETWEEN_MODES } from '../map-measure/between-assets-parts'
import { betweenLinkText } from '../map-measure/between-link-text'
import { BetweenScope } from '../map-measure/between-scope'
import { betweenTable, tableCopyText } from '../map-measure/between-table-model'
import type { MeasureView } from '../map-measure/measure-tab'
import { towardRowText } from '../map-measure/toward-row-text'
import { TargetOptions, parseTarget, targetValue } from '../map-measure/toward-target-list'
import type { BetweenAssets } from '../map-measure/use-between-assets'
import { PhoneAimButton, PhoneMeasureFooter, PhoneSegmented } from './phone-measure-parts'

// « Entre moyens » on a phone. No table: touching a Moyen (in the list or on the map) makes it
// the target, and the list gives every other Moyen toward it. « Copier le tableau » puts the
// desktop's table in the clipboard.

const ROW_CLASS = 'flex min-h-14 w-full items-center gap-3 border-b px-4 py-2 text-left text-base'
const COPIED_MS = 2000

type Text = { text: string; title?: string; muted?: boolean }

function Value({ value }: { value: Text }) {
	return (
		<span
			className={cn(
				'whitespace-nowrap font-semibold tabular-nums',
				value.muted && 'font-normal text-muted-foreground',
			)}
		>
			{value.text}
			{value.title && <span className="sr-only"> ({value.title})</span>}
		</span>
	)
}

function CopyTable({ between }: { between: BetweenAssets }) {
	const { t } = useTranslation()
	const [copied, setCopied] = useState(false)
	useEffect(() => {
		if (!copied) return
		const timer = setTimeout(() => setCopied(false), COPIED_MS)
		return () => clearTimeout(timer)
	}, [copied])
	const copy = () => {
		const { mode, assets, matrix } = between
		const unit = mode === 'travel' ? 'tableCopyMinutes' : 'tableCopyMeters'
		const text = tableCopyText(
			betweenTable(mode, assets, matrix),
			mode,
			t(`workspace.map.measure.${unit}`),
		)
		void navigator.clipboard.writeText(text).then(() => setCopied(true))
	}
	return (
		<button
			type="button"
			onClick={copy}
			data-testid="phone-measure-copy"
			className="inline-flex min-h-11 items-center gap-1.5 text-base font-bold text-primary"
		>
			<Copy className="size-5" aria-hidden="true" />
			{t(copied ? 'workspace.map.measure.phone.copied' : 'workspace.map.measure.phone.copyTable')}
		</button>
	)
}

function ListHead({ between, label }: { between: BetweenAssets; label: string }) {
	// In travel time toward one target, only the times toward it are asked: no table to copy.
	const copyable = between.mode === 'crow' || between.toward.target.kind === 'all'
	return (
		<div className="flex min-h-11 items-center justify-between gap-3 px-4">
			<p className="text-base text-muted-foreground">{label}</p>
			{copyable && <CopyTable between={between} />}
		</div>
	)
}

// Each Moyen and its nearest. Touching one makes it the target.
function NearestList({ between, now }: { between: BetweenAssets; now: number }) {
	const { t, i18n } = useTranslation()
	return (
		<>
			<ListHead between={between} label={t('workspace.map.measure.phone.nearestOfEach')} />
			<ul>
				{between.nearest.map((row) => {
					const value = row.link && betweenLinkText(t, between.mode, row.link, i18n.language, now)
					return (
						<li key={row.from.id}>
							<button
								type="button"
								className={ROW_CLASS}
								data-testid="map-measure-nearest"
								onClick={() => between.toward.setTarget({ kind: 'asset', id: row.from.id })}
							>
								<span className="min-w-0 flex-1">
									<span className="block truncate">{row.from.name}</span>
									{row.to && (
										<span className="block truncate text-muted-foreground">→ {row.to.name}</span>
									)}
								</span>
								{value && <Value value={value} />}
							</button>
						</li>
					)
				})}
			</ul>
		</>
	)
}

// Every Moyen toward the target, the fastest (or nearest) first. Touching a row puts its trip
// forward on the map, touching it again takes it back.
function TowardList({ between, now }: { between: BetweenAssets; now: number }) {
	const { t, i18n } = useTranslation()
	const { toward, mode, hoveredAssetId, onHoverAsset } = between
	const { setPointerOnList } = toward
	// Another target, leaving the tab or closing the panel takes the trip put forward with it.
	const clear = useRef(onHoverAsset)
	clear.current = onHoverAsset
	const target = targetValue(toward.target)
	// biome-ignore lint/correctness/useExhaustiveDependencies: `target` changing is what clears it.
	useEffect(
		() => () => {
			clear.current(null)
			setPointerOnList(false)
		},
		[target, setPointerOnList],
	)
	// A row put forward keeps its place in the list, as under the pointer on a desktop.
	const putForward = (assetId: string | null) => {
		onHoverAsset(assetId)
		setPointerOnList(assetId !== null)
	}
	if (toward.waitingForClick) return null
	if (toward.loading) return <Note text="…" />
	if (toward.rows.length === 0) return <Note text={t('workspace.map.measure.noOther')} />
	const label = mode === 'travel' ? 'fastestFirst' : 'nearestFirst'
	return (
		<>
			<ListHead between={between} label={t(`workspace.map.measure.${label}`)} />
			<ul>
				{toward.rows.map((row) => {
					const forward = hoveredAssetId === row.asset.id
					return (
						<li key={row.asset.id}>
							<button
								type="button"
								aria-pressed={forward}
								className={cn(ROW_CLASS, forward && 'bg-primary/10')}
								data-testid="map-measure-toward"
								onClick={() => putForward(forward ? null : row.asset.id)}
							>
								<span className="min-w-0 flex-1 truncate">{row.asset.name}</span>
								<Value value={towardRowText(t, mode, row, i18n.language, now)} />
							</button>
						</li>
					)
				})}
			</ul>
			{toward.more && (
				<Button variant="outline" className="mx-4 my-3 h-11" onClick={toward.showMore}>
					{t('workspace.map.measure.showMore')}
				</Button>
			)}
		</>
	)
}

function Note({ text }: { text: string }) {
	return <p className="px-4 text-base text-muted-foreground">{text}</p>
}

function BetweenList({ between }: { between: BetweenAssets }) {
	const { t } = useTranslation()
	const now = useNow()
	if (between.tooMany) return <Note text={t('workspace.map.measure.tooMany')} />
	if (between.toward.target.kind !== 'all') return <TowardList between={between} now={now} />
	if (between.assets.length < 2) return <Note text={t('workspace.map.measure.needTwo')} />
	return <NearestList between={between} now={now} />
}

export function PhoneMeasureBetween({
	measure,
	between,
}: {
	measure: MeasureView
	between: BetweenAssets
}) {
	const { t } = useTranslation()
	const { toward } = between
	return (
		<>
			<div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-3">
				<div className="flex flex-col gap-3 px-4 pt-3 pb-1">
					<BetweenScope scope={between.scope} phone />
					<PhoneSegmented modes={BETWEEN_MODES} value={between.mode} onChange={between.setMode} />
					<label className="flex items-center gap-3 text-base">
						<span className="text-muted-foreground">{t('workspace.map.measure.toward')}</span>
						<select
							className="h-12 min-w-0 flex-1 rounded-xl border bg-background px-3 text-base"
							data-testid="map-measure-target"
							value={targetValue(toward.target)}
							onChange={(event) => toward.setTarget(parseTarget(event.target.value))}
						>
							<TargetOptions between={between} />
						</select>
					</label>
				</div>
				<BetweenList between={between} />
			</div>
			{toward.waitingForClick && (
				<PhoneMeasureFooter>
					<PhoneAimButton
						measure={measure}
						icon={<Crosshair className="size-5" />}
						label={(snap) =>
							snap
								? t('workspace.map.measure.phone.aimNamed', { name: snap.name })
								: t('workspace.map.measure.phone.aimHere')
						}
						onAim={(at, snap) =>
							toward.setTarget(snap ? { kind: snap.kind, id: snap.id } : { kind: 'point', at })
						}
					/>
				</PhoneMeasureFooter>
			)}
		</>
	)
}
