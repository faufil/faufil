import { Plus, Undo2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import { DISTANCE_MODES, Total, legValue } from '../map-measure/distance-tab'
import { aimedPoint } from '../map-measure/measure-aim'
import type { MeasureView } from '../map-measure/measure-tab'
import { PhoneAimButton, PhoneMeasureFooter, PhoneSegmented } from './phone-measure-parts'

// The Distance tab on a phone: the points come from the viseur, or from a touch on a Moyen or
// a POI. The arrow takes the last one back, « Effacer » all of them.
export function PhoneMeasureDistance({ measure }: { measure: MeasureView }) {
	const { t, i18n } = useTranslation()
	const { placed, summary } = measure
	return (
		<>
			<div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-3">
				<PhoneSegmented modes={DISTANCE_MODES} value={measure.mode} onChange={measure.setMode} />
				{placed.length === 0 ? (
					<p className="text-base text-muted-foreground">
						{t('workspace.map.measure.phone.empty')}
					</p>
				) : (
					<>
						<div className="flex items-center justify-between gap-3">
							<Total summary={summary} />
							<button
								type="button"
								onClick={measure.clear}
								data-testid="phone-measure-clear"
								className="min-h-11 text-base font-bold text-primary"
							>
								{t('workspace.map.measure.clear')}
							</button>
						</div>
						<ol className="flex flex-col" data-testid="map-measure-points">
							{placed.map((point, index) => (
								// biome-ignore lint/suspicious/noArrayIndexKey: a point is its place in the list.
								<li key={index} className="flex min-h-8 items-center gap-2.5 text-base">
									<span className="flex size-6 flex-none items-center justify-center rounded-full bg-foreground text-sm font-bold text-background">
										{index + 1}
									</span>
									<span className="min-w-0 flex-1 truncate">
										{point.name ?? t('workspace.map.measure.point', { n: index + 1 })}
									</span>
									<span className="whitespace-nowrap text-muted-foreground tabular-nums">
										{index > 0 && legValue(summary.legs[index - 1], t, i18n.language)}
									</span>
								</li>
							))}
						</ol>
					</>
				)}
			</div>
			<PhoneMeasureFooter>
				<Button
					variant="outline"
					className="size-12 flex-none"
					disabled={placed.length === 0}
					onClick={measure.removeLast}
					aria-label={t('workspace.map.measure.undoHint')}
					data-testid="phone-measure-undo"
				>
					<Undo2 className="size-5" />
				</Button>
				<PhoneAimButton
					measure={measure}
					icon={<Plus className="size-5" />}
					label={(snap) =>
						snap
							? t('workspace.map.measure.phone.addNamed', { name: snap.name })
							: t('workspace.map.measure.phone.addPoint')
					}
					onAim={(at, snap) => measure.add(aimedPoint(snap, at))}
				/>
			</PhoneMeasureFooter>
		</>
	)
}
