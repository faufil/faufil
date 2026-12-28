// The catalog half of « Ajouter un calque » (design 1514, screen 4):
// categories with their counts on the left, cards on the right. Each card
// shows what the source becomes once added: tiles drawn as they are, or
// objects the server reads (Objets de calque, or a Calque lié past 2 000).

import { Check, Grid2x2, Pencil, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { MapLayerSuggestion } from '@/lib/layer-catalog/search'
import { cn } from '@/lib/utils'

const PREFIX = 'mapLayers.catalog'

export function CategoryList({
	total,
	categories,
	value,
	onChange,
}: {
	total: number
	categories: Array<{ category: string; count: number }>
	value: string | null
	onChange: (category: string | null) => void
}) {
	const { t } = useTranslation()
	const rows = [{ category: null, count: total }, ...categories]
	return (
		<nav aria-label={t(`${PREFIX}.categoriesLabel`)} className="flex flex-col gap-0.5">
			{rows.map((row) => (
				<button
					key={row.category ?? 'all'}
					type="button"
					aria-pressed={value === row.category}
					onClick={() => onChange(row.category)}
					className={cn(
						'flex items-center justify-between rounded-md px-2.5 py-1.5 text-left text-sm transition-colors',
						value === row.category ? 'bg-primary/10 font-medium text-primary' : 'hover:bg-muted',
					)}
				>
					<span>
						{row.category === null
							? t(`${PREFIX}.allCategories`)
							: t(`${PREFIX}.categories.${row.category}`, { defaultValue: row.category })}
					</span>
					<span className="text-xs text-muted-foreground tabular-nums">{row.count}</span>
				</button>
			))}
		</nav>
	)
}

function NatureBadge({ kind }: { kind: MapLayerSuggestion['kind'] }) {
	const { t } = useTranslation()
	const tiles = kind === 'raster-tiles'
	const Icon = tiles ? Grid2x2 : Pencil
	const key = tiles ? 'tiles' : 'objects'
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<span
					className={cn(
						'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs',
						tiles ? 'bg-muted/50' : 'border-primary/30 bg-primary/5 text-primary',
					)}
				>
					<Icon className="size-3" />
					{t(`${PREFIX}.nature.${key}`)}
				</span>
			</TooltipTrigger>
			<TooltipContent>{t(`${PREFIX}.natureHint.${key}`)}</TooltipContent>
		</Tooltip>
	)
}

function formatCoverage(coverage: string, language: string, t: (key: string) => string): string {
	if (coverage === 'world') return t(`${PREFIX}.coverageWorld`)
	if (coverage === 'regional') return t(`${PREFIX}.coverageRegional`)
	try {
		return new Intl.DisplayNames([language], { type: 'region' }).of(coverage) ?? coverage
	} catch {
		return coverage
	}
}

export type CardState = 'ready' | 'added' | 'pending' | 'needs-perimeter'

export function CatalogCard({
	suggestion,
	state,
	onAdd,
}: {
	suggestion: MapLayerSuggestion
	state: CardState
	onAdd: () => void
}) {
	const { t, i18n } = useTranslation()
	const name = suggestion.draft.name
	const details = [
		t(`${PREFIX}.categories.${suggestion.category}`, { defaultValue: suggestion.category }),
		suggestion.draft.sourceLabel,
		formatCoverage(suggestion.coverage, i18n.language, t),
	].join(' · ')

	const button = (
		<Button
			type="button"
			size="sm"
			variant="outline"
			disabled={state !== 'ready'}
			aria-label={`${t(`${PREFIX}.add`)} ${name}`}
			onClick={onAdd}
		>
			<Plus />
			{t(`${PREFIX}.add`)}
		</Button>
	)

	return (
		<li className="flex flex-col gap-2 rounded-lg border p-3" data-testid="catalog-card">
			<div className="flex flex-col gap-0.5">
				<span className="text-sm font-medium">{name}</span>
				<span className="text-xs text-muted-foreground">{details}</span>
				<Tooltip>
					<TooltipTrigger asChild>
						<span className="truncate text-xs text-muted-foreground">{suggestion.license}</span>
					</TooltipTrigger>
					<TooltipContent className="max-w-sm">{suggestion.license}</TooltipContent>
				</Tooltip>
			</div>
			<div className="mt-auto flex items-center justify-between gap-2">
				<NatureBadge kind={suggestion.kind} />
				{state === 'added' ? (
					<span className="flex items-center gap-1 text-xs text-muted-foreground">
						<Check className="size-3.5" />
						{t(`${PREFIX}.alreadyAdded`)}
					</span>
				) : state === 'needs-perimeter' ? (
					<Tooltip>
						<TooltipTrigger asChild>
							<span>{button}</span>
						</TooltipTrigger>
						<TooltipContent>{t(`${PREFIX}.needsPerimeter`)}</TooltipContent>
					</Tooltip>
				) : (
					button
				)}
			</div>
		</li>
	)
}
