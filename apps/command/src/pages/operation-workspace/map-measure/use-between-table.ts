import { useCallback, useEffect, useMemo, useState } from 'react'

import { useEscapeToDismiss } from '../use-escape-to-dismiss'
import { betweenTable } from './between-table-model'
import type { BetweenAssets } from './use-between-assets'
import type { RunMeasureRoute } from './use-measure-route'
import { type TableCellRef, useTableRoute } from './use-table-route'

// Kept beside « Mesurer »: Escape on the table goes back to the panel, it does not close it.
export function useTableOpenState() {
	const [open, setOpen] = useState(false)
	return { open, setOpen }
}

// « Ouvrir le tableau »: the table replaces the panel at the bottom of the
// map, the hovered case shows its trip. The cross or Escape goes back to the panel.
export function useBetweenTable(options: {
	// Asked from the panel, kept by `useTableOpenState`.
	open: boolean
	setOpen: (open: boolean) => void
	// « Mesurer » open on « Entre moyens »: closing it closes the table too.
	shown: boolean
	between: BetweenAssets
	// Escape closes an open context menu first.
	menuOpen: boolean
	run: RunMeasureRoute
}) {
	const { setOpen, between, run, shown } = options
	const { mode, assets, matrix, tooMany } = between
	// The table counts every Moyen: « Vers » a target, it gives way to the panel.
	const open = options.open && shown && between.toward.target.kind === 'all'
	useEffect(() => {
		if (!shown) setOpen(false)
	}, [shown, setOpen])
	const [cell, setCell] = useState<TableCellRef | null>(null)
	const close = useCallback(() => setOpen(false), [setOpen])
	useEffect(() => {
		if (!open) setCell(null)
	}, [open])
	useEscapeToDismiss(open && !options.menuOpen, close)
	// Beyond 100 Moyens in travel time nothing is asked: the table says so instead of « … ».
	const shownRows = open && !tooMany
	const rows = useMemo(
		() => (shownRows ? betweenTable(mode, assets, matrix) : []),
		[shownRows, mode, assets, matrix],
	)
	const route = useTableRoute(shownRows ? cell : null, mode, assets, run)
	return {
		open,
		openTable: useCallback(() => setOpen(true), [setOpen]),
		close,
		rows,
		mode,
		setMode: between.setMode,
		cell,
		setCell,
		route,
		tooMany,
		// Every Moyen of the table, to frame the map above it.
		assets,
	}
}

export type BetweenTable = ReturnType<typeof useBetweenTable>
