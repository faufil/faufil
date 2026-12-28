import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import type { JoinLinkSheetDetails } from './join-link-print-sheet'

// "Plein écran": the QR code on white, as large as the window allows, to
// hold up to a group. Uses the Fullscreen API when the browser accepts it, and
// otherwise covers the whole window. Escape or a click closes it and goes back
// to the "QR code prêt" dialog, which stays open.
//
// Portalled to <body> so `fixed inset-0` covers the window (the dialog content
// is transformed, which would otherwise make it the containing block). React
// events still bubble through the portal to the dialog, so Radix counts a click
// here as inside the dialog and does not dismiss it.
export function JoinLinkFullscreen({
	qrImage,
	details,
	onClose,
}: {
	qrImage: string
	details: JoinLinkSheetDetails
	onClose: () => void
}) {
	const { t } = useTranslation()
	const ref = useRef<HTMLDivElement>(null)
	const onCloseRef = useRef(onClose)
	onCloseRef.current = onClose

	useEffect(() => {
		const element = ref.current
		if (!element) return
		const close = () => onCloseRef.current()
		const handleFullscreenChange = () => {
			if (!document.fullscreenElement) close()
		}
		// Window capture runs before Radix's own Escape listener on the document,
		// so Escape closes only this view, never the dialog behind it.
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key !== 'Escape') return
			event.stopPropagation()
			event.preventDefault()
			close()
		}
		document.addEventListener('fullscreenchange', handleFullscreenChange)
		window.addEventListener('keydown', handleKeyDown, true)
		element.requestFullscreen?.().catch(() => {
			// Refused (iframe, permissions): the fixed overlay already covers the window.
		})
		return () => {
			document.removeEventListener('fullscreenchange', handleFullscreenChange)
			window.removeEventListener('keydown', handleKeyDown, true)
			if (document.fullscreenElement === element) void document.exitFullscreen()
		}
	}, [])

	return createPortal(
		// biome-ignore lint/a11y/useKeyWithClickEvents: Escape is handled on the window above.
		<div
			ref={ref}
			data-testid="join-link-fullscreen"
			className="pointer-events-auto fixed inset-0 z-[100] flex cursor-pointer flex-col items-center justify-center gap-6 bg-white p-8 text-center text-black"
			onClick={() => onCloseRef.current()}
		>
			<img
				src={qrImage}
				alt={t('operationJoinLinks.qrAlt')}
				className="aspect-square w-[min(85vw,70vh)]"
			/>
			<div className="flex flex-col gap-1">
				<p className="text-3xl font-semibold">{details.operationName}</p>
				<p className="text-xl">
					{[details.organizationName, details.roleLabel].filter(Boolean).join(' · ')}
				</p>
			</div>
		</div>,
		document.body,
	)
}
