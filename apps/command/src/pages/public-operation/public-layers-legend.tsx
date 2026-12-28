import { useQuery } from '@tanstack/react-query'
import { Image, Map as MapIcon } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { publicLegendRows } from '@/lib/layer-tree/public-legend'
import { useTRPC } from '@/lib/trpc'
import { useCompactLayout } from '@/lib/use-compact-layout'

import { PublicRowLegend } from './public-row-legend'

const INDENT_PX = 12

// (mockup 9) — the public link's legend: the Calques and
// Sources shown by default, read-only. Nothing at all when none is shown.
export function PublicLayersLegend({ operationId }: { operationId: string }) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data: tree } = useQuery(trpc.layer.tree.queryOptions({ operationId }))
	const rows = useMemo(() => (tree ? publicLegendRows(tree) : []), [tree])
	// On a phone the Calques are behind the map's own button.
	const compact = useCompactLayout()
	if (compact || rows.length === 0) return null

	return (
		<section
			aria-label={t('publicOperation.layersLegend')}
			className="absolute top-16 left-4 z-30 flex max-h-[calc(100%-6rem)] w-64 flex-col gap-2 overflow-y-auto rounded-xl bg-popover p-3 text-popover-foreground shadow-md ring-1 ring-foreground/10"
		>
			<h2 className="font-medium text-sm">{t('publicOperation.layersLegend')}</h2>
			<ul className="flex flex-col gap-1.5">
				{rows.map((row) => (
					<li key={row.id} style={{ paddingLeft: row.depth * INDENT_PX }}>
						<div className="flex items-center gap-2 text-sm">
							{row.kind === 'layer' ? (
								<span
									aria-hidden
									className="size-3 shrink-0 rounded-[3px]"
									style={{ backgroundColor: row.color }}
								/>
							) : row.kind === 'image' ? (
								<Image aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
							) : (
								<MapIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
							)}
							<span className="truncate">{row.name}</span>
						</div>
						{tree && <PublicRowLegend row={row} tree={tree} />}
					</li>
				))}
			</ul>
		</section>
	)
}
