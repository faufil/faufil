import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { type WorkspaceLayout, tabFrameClass } from './phone-layout'
import { SHEET_CSS_HEIGHT, type SheetHeight, mapBottomInset, nextSheetHeight } from './phone-sheet'
import { phoneFrame } from './phone-tabs'
import type { PhoneSheet } from './use-phone-sheet'
import { useSheetDrag } from './use-sheet-drag'

// /§4 — the box around a map tab's panel. On the desktop a bare `contents` box,
// as before. On a phone, for Pilotage, Points, Routage and Calques, a panel over the map at one
// of three heights, with its handle. One element in both layouts, so the tab never remounts.
export function PhoneTabFrame({
	layout,
	segment,
	sheet,
	children,
}: {
	layout: WorkspaceLayout
	segment: string | undefined
	sheet: PhoneSheet
	children: ReactNode
}) {
	const frameRef = useRef<HTMLDivElement>(null)
	const frame = layout === 'phone' ? phoneFrame(segment) : 'none'
	const isSheet = frame === 'sheet'
	const { sheetHeight, setSheetHeight, setMapInset } = sheet
	const drag = useSheetDrag(frameRef, setSheetHeight)
	const areaPx = useParentHeight(frameRef, isSheet)

	// A full-screen tab hides the map: its inset stays, so going back to the panel moves nothing.
	useEffect(() => {
		if (frame !== 'full') setMapInset(isSheet ? mapBottomInset(sheetHeight, areaPx) : 0)
	}, [setMapInset, frame, isSheet, sheetHeight, areaPx])

	return (
		<div
			ref={frameRef}
			className={tabFrameClass(layout, segment)}
			style={isSheet ? { height: SHEET_CSS_HEIGHT[sheetHeight] } : undefined}
			// « Mesurer »'s panel covers it (phone-measure-sheet.tsx): the tab stays mounted, out of reach.
			inert={isSheet && sheet.measureOpen}
			{...(isSheet ? drag : {})}
		>
			{isSheet && (
				<SheetHandle height={sheetHeight} onClick={() => setSheetHeight(nextSheetHeight)} />
			)}
			{children}
		</div>
	)
}

export function SheetHandle({ height, onClick }: { height: SheetHeight; onClick: () => void }) {
	const { t } = useTranslation()
	return (
		<div data-sheet-handle className="flex-none!">
			{/* The action first, then the height it is at: « Agrandir le panneau (à mi-hauteur) ». */}
			<button
				type="button"
				aria-label={t(
					height === 'high' ? 'workspace.phone.sheet.shrink' : 'workspace.phone.sheet.grow',
					{ height: t(`workspace.phone.sheet.height.${height}`) },
				)}
				onClick={onClick}
				className="flex h-7 w-full cursor-grab items-center justify-center focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
			>
				<span aria-hidden="true" className="h-1.5 w-10 rounded-full bg-muted-foreground/40" />
			</button>
		</div>
	)
}

// The panel's heights are fractions of the area above the bottom bar: the map's inset follows it.
function useParentHeight(ref: RefObject<HTMLElement | null>, enabled: boolean): number {
	const [height, setHeight] = useState(0)
	useEffect(() => {
		const parent = ref.current?.parentElement
		if (!enabled || !parent) return
		setHeight(parent.clientHeight)
		const observer = new ResizeObserver(() => setHeight(parent.clientHeight))
		observer.observe(parent)
		return () => observer.disconnect()
	}, [ref, enabled])
	return height
}
