import { useNavigate } from '@tanstack/react-router'
import { type RefObject, useCallback, useLayoutEffect, useState } from 'react'

export interface MessagesRowWidths {
	windowPx: number
	rowPx: number
}

// The window, and the row the Messages panel shares with the map: the panel's positioned
// ancestor (`relative` on both hosts), the same box the folded panel covers. Without a row to
// measure (jsdom), the row counts as wide enough: the three columns, as before.
export function useMessagesRowWidths(rootRef: RefObject<HTMLElement | null>): MessagesRowWidths {
	const [widths, setWidths] = useState<MessagesRowWidths>(() => ({
		windowPx: typeof window === 'undefined' ? 0 : window.innerWidth,
		rowPx: Number.POSITIVE_INFINITY,
	}))
	useLayoutEffect(() => {
		const row = rootRef.current?.offsetParent
		const measure = () =>
			setWidths({
				windowPx: window.innerWidth,
				rowPx: row ? row.getBoundingClientRect().width : Number.POSITIVE_INFINITY,
			})
		measure()
		window.addEventListener('resize', measure)
		const observer =
			row && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
		if (row) observer?.observe(row)
		return () => {
			window.removeEventListener('resize', measure)
			observer?.disconnect()
		}
	}, [rootRef])
	return widths
}

// With the map folded behind Messages, showing something on it goes to Pilotage.
export function useRevealPilotage(operationId: string): () => void {
	const navigate = useNavigate()
	return useCallback(() => {
		navigate({
			to: '/operations/$operationId/equipes',
			params: { operationId },
			search: (prev) => prev,
		})
	}, [navigate, operationId])
}
