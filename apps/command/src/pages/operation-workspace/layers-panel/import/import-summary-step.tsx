import { Link2, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { SuggestionPerimeter } from '@/lib/layer-catalog/search'
import type { LayerImportStage } from '@/lib/layer-import-api'
import type { ImportPlan } from '@/lib/layer-import-plan'

import { CopiedSummary } from './copied-summary'
import { ExtentMinimap } from './extent-minimap'

// Step 2 (maquettes 5 and 6) — what the server read: counts by geometry, the
// attributes, the projection it recognised, and the extent next to the Périmètre.
// Over 2 000 objects the source becomes a read-only Calque lié, said here.
export function ImportSummaryStep({
	stage,
	plan,
	perimeterOnly,
	perimeter,
	sourceName,
	name,
	onPerimeterOnlyChange,
}: {
	stage: LayerImportStage
	plan: ImportPlan
	perimeterOnly: boolean
	perimeter: SuggestionPerimeter | null | undefined
	sourceName: string
	name: string
	onPerimeterOnlyChange: (value: boolean) => void
}) {
	const { t } = useTranslation()
	if (stage.format === 'pmtiles') return <CopiedSummary {...{ stage, name, sourceName }} />
	const prefix = 'workspace.layersPanel.importWizard.summary'
	const { byGeometry } = stage
	const tiles = [
		{ key: 'point', count: byGeometry.point },
		{ key: 'line', count: byGeometry.line },
		{ key: 'polygon', count: byGeometry.polygon },
	].filter((tile) => tile.count > 0)

	return (
		<div className="flex flex-col gap-4" data-testid="import-summary">
			<p className="truncate text-sm font-medium">{sourceName}</p>
			<div className="grid grid-cols-[1fr_11rem] gap-4">
				<div className="flex flex-col gap-3">
					<div className="grid grid-cols-2 gap-2">
						{tiles.map((tile) => (
							<div key={tile.key} className="rounded-lg bg-muted/60 p-3">
								<div className="text-xl font-semibold tabular-nums">
									{tile.count.toLocaleString()}
								</div>
								<p className="text-xs text-muted-foreground">
									{t(`${prefix}.geometry.${tile.key}`, { count: tile.count })}
								</p>
							</div>
						))}
						<div className="rounded-lg bg-muted/60 p-3">
							<div className="text-xl font-semibold tabular-nums">{stage.attributes.length}</div>
							<p className="text-xs text-muted-foreground">
								{t(`${prefix}.attributes`, { count: stage.attributes.length })}
							</p>
						</div>
					</div>
					{stage.attributes.length > 0 && (
						<p className="text-xs text-muted-foreground">
							{t(`${prefix}.attributeList`, { list: stage.attributes.slice(0, 8).join(', ') })}
						</p>
					)}
					<p className="text-xs text-muted-foreground">
						{t(`${prefix}.crs`, { name: stage.crs.name })}
					</p>
				</div>
				<ExtentMinimap extent={stage.extent} perimeter={perimeter} />
			</div>

			{stage.invalidCount > 0 && (
				<div
					className="flex gap-2 rounded-lg border border-warning/50 bg-warning/15 p-3 text-sm"
					data-testid="import-invalid-notice"
				>
					<TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-warning" />
					<p>
						{t(`${prefix}.invalid`, { count: stage.invalidCount })}{' '}
						{t(`${prefix}.valid`, { count: stage.validCount })}
					</p>
				</div>
			)}

			{plan.linked && (
				<div
					className="flex gap-3 rounded-lg bg-warning/15 p-3 text-sm"
					data-testid="import-linked-notice"
				>
					<Link2 className="mt-0.5 size-4 shrink-0" />
					<div>
						<p className="font-medium">{t(`${prefix}.linkedTitle`)}</p>
						<p className="text-muted-foreground">{t(`${prefix}.linkedBody`)}</p>
					</div>
				</div>
			)}
			{(plan.perimeterOffer !== null || perimeterOnly) && (
				<button
					type="button"
					className="w-fit text-left text-sm text-primary underline"
					onClick={() => onPerimeterOnlyChange(!perimeterOnly)}
				>
					{perimeterOnly
						? t(`${prefix}.keepAll`)
						: t(`${prefix}.perimeterOnly`, { count: plan.perimeterOffer ?? 0 })}
				</button>
			)}
		</div>
	)
}
