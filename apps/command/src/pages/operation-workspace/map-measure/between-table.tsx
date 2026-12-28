import { Copy, X } from 'lucide-react'
import { memo, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { cn } from '@/lib/utils'

import { useNow } from '../asset-row-secondary-line'
import type { BetweenLink, BetweenMode } from './between-assets-model'
import { BETWEEN_MODES } from './between-assets-parts'
import { betweenLinkText } from './between-link-text'
import { type TableRow, type TintStep, tableCopyText } from './between-table-model'
import { MeasureSegmented } from './measure-segmented'
import type { BetweenTable } from './use-between-table'
import type { TableCellRef } from './use-table-route'

// The shade of `primary` behind each step, light then dark: the text stays at 4.5:1 over all
// of them (between-table.test.ts). Written out whole for Tailwind.
export const TINT_SHADES: Record<TintStep, { light: number; dark: number } | null> = {
	0: null,
	1: { light: 50, dark: 900 },
	2: { light: 100, dark: 800 },
	3: { light: 200, dark: 700 },
}
export const TINT_CLASS: Record<TintStep, string> = {
	0: '',
	1: 'bg-primary-50 dark:bg-primary-900',
	2: 'bg-primary-100 dark:bg-primary-800',
	3: 'bg-primary-200 dark:bg-primary-700',
}

const DASH = '–'

// A case without value says « – », its reason in the tooltip; « … » while the server answers.
function cellText(
	t: (key: string, options?: Record<string, unknown>) => string,
	mode: BetweenMode,
	link: BetweenLink,
	locale: string,
	now: number,
): { text: string; title: string | undefined; stale: boolean } {
	const value = betweenLinkText(t, mode, link, locale, now)
	if (link.state === 'pending') return { text: '…', title: undefined, stale: false }
	if (link.state !== 'ok') return { text: DASH, title: value.text, stale: false }
	return { text: value.text, title: value.title, stale: link.stale }
}

// Memoized: hovering a case re-renders only the cases whose state changes, beyond 40 Moyens too.
const Cell = memo(function Cell(props: {
	link: BetweenLink | null
	tint: TintStep
	mode: BetweenMode
	active: boolean
	now: number
	onEnter: (cell: TableCellRef) => void
}) {
	const { t, i18n } = useTranslation()
	const { link, active } = props
	if (!link) return <td className="rounded bg-muted" />
	const value = cellText(t, props.mode, link, i18n.language, props.now)
	const enter = () => props.onEnter({ fromId: link.from.id, toId: link.to.id })
	return (
		<td
			// biome-ignore lint/a11y/noNoninteractiveTabindex: Tab reaches each case to show its trip.
			tabIndex={0}
			title={value.title}
			data-testid="map-measure-table-cell"
			onMouseEnter={enter}
			onFocus={enter}
			className={cn(
				'h-[22px] rounded px-1 text-center whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring',
				active ? 'bg-foreground font-semibold text-background' : TINT_CLASS[props.tint],
				value.stale && !active && 'italic',
			)}
		>
			{value.text}
			{value.title && <span className="sr-only"> ({value.title})</span>}
		</td>
	)
})

const Row = memo(function Row(props: {
	row: TableRow
	mode: BetweenMode
	hoveredTo: string | null
	hovered: boolean
	now: number
	onEnter: (cell: TableCellRef) => void
}) {
	const { row, hoveredTo } = props
	return (
		<tr>
			<th
				scope="row"
				className={cn(
					'sticky left-0 z-10 max-w-[180px] truncate bg-popover pr-2 text-left text-[13px]',
					props.hovered ? 'font-semibold' : 'font-normal',
				)}
				title={row.from.name}
			>
				{row.from.name}
			</th>
			{row.cells.map((cell) => (
				<Cell
					key={cell.to.id}
					{...{ link: cell.link, tint: cell.tint, mode: props.mode, now: props.now }}
					active={props.hovered && hoveredTo === cell.to.id}
					onEnter={props.onEnter}
				/>
			))}
		</tr>
	)
})

function CopyButton({ table }: { table: BetweenTable }) {
	const { t } = useTranslation()
	const copy = () => {
		const unit = table.mode === 'travel' ? 'tableCopyMinutes' : 'tableCopyMeters'
		const text = tableCopyText(table.rows, table.mode, t(`workspace.map.measure.${unit}`))
		void navigator.clipboard
			.writeText(text)
			.then(() => toast(t('workspace.map.measure.tableCopied')))
	}
	return (
		<button
			type="button"
			onClick={copy}
			data-testid="map-measure-table-copy"
			className="inline-flex h-8 items-center gap-1.5 rounded-lg border bg-background px-2.5 text-[13px] hover:bg-accent"
		>
			<Copy className="size-3.5" />
			{t('workspace.map.measure.tableCopy')}
		</button>
	)
}

// « Entre moyens » in a table at the bottom of the map: « De ↓ vers → », the
// first row and column fixed while scrolling, 40 % of the map high at most.
export function BetweenTableView({ table }: { table: BetweenTable }) {
	const { t } = useTranslation()
	const now = useNow()
	const { setCell, mode } = table
	// The case left by the pointer stays chosen until another: its trip stays on the map.
	// Closing drops the hovered case with the table.
	const setCellRef = useRef(setCell)
	setCellRef.current = setCell
	useEffect(() => () => setCellRef.current(null), [])
	return (
		<section
			aria-label={t('workspace.map.measure.table')}
			data-testid="map-measure-table"
			className="absolute right-3 bottom-3 left-3 z-40 flex max-h-[40%] flex-col rounded-xl bg-popover px-3.5 pt-2.5 pb-3 text-popover-foreground shadow-md ring-1 ring-foreground/10"
		>
			<div className="mb-1.5 flex items-center gap-3">
				<h2 className="font-heading text-base font-semibold">
					{t('workspace.map.measure.tabBetween')}
				</h2>
				<div className="w-[250px]">
					<MeasureSegmented modes={BETWEEN_MODES} value={mode} onChange={table.setMode} />
				</div>
				<span className="flex-1" />
				{!table.tooMany && <CopyButton table={table} />}
				<button
					type="button"
					onClick={table.close}
					aria-label={t('workspace.map.measure.tableClose')}
					title={t('workspace.map.measure.tableClose')}
					data-testid="map-measure-table-close"
					className="inline-flex size-8 items-center justify-center rounded-lg border bg-background hover:bg-accent"
				>
					<X className="size-4" />
				</button>
			</div>
			{table.tooMany ? (
				<p className="text-sm text-muted-foreground">{t('workspace.map.measure.tooMany')}</p>
			) : (
				<TableGrid table={table} now={now} />
			)}
		</section>
	)
}

function TableGrid({ table, now }: { table: BetweenTable; now: number }) {
	const { t } = useTranslation()
	const { rows, cell, setCell, mode } = table
	return (
		<div className="min-h-0 overflow-auto">
			<table className="w-full border-separate border-spacing-0.5 text-[12.5px] tabular-nums">
				<thead>
					<tr>
						<th className="sticky top-0 left-0 z-20 bg-popover text-left font-normal text-muted-foreground">
							{t('workspace.map.measure.tableCorner')}
						</th>
						{rows.map(({ from }) => (
							<th
								key={from.id}
								scope="col"
								title={from.name}
								className={cn(
									'sticky top-0 z-10 min-w-[64px] max-w-[96px] bg-popover px-0.5 pb-0.5 align-bottom text-xs leading-tight',
									cell?.toId === from.id ? 'font-semibold' : 'font-normal',
								)}
							>
								<span className="line-clamp-2">{from.name}</span>
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{rows.map((row) => {
						const hovered = cell?.fromId === row.from.id
						return (
							<Row
								key={row.from.id}
								{...{ row, mode, now, hovered, onEnter: setCell }}
								hoveredTo={hovered ? (cell?.toId ?? null) : null}
							/>
						)
					})}
				</tbody>
			</table>
		</div>
	)
}
