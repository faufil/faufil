import { Reply, X } from 'lucide-react'
import { type FocusEvent, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { BUBBLE_DURATION_MS } from '@/lib/message-bubble-queue'

import { MapBubbleThumbnail } from './message-bubble-attachments'
import { UrgentTag } from './message-bubble-parts'
import { formatMapBubbleSuffix } from './message-meta'
import { MapBubbleBody, type MapBubbleText } from './message-text'
import { MessageTime } from './message-written-at'

// Where the bubble sits: above its Moyen's marker, or docked bottom-left of the map when that
// Moyen is out of view, has no marker, or the author is on no Moyen.
export type BubblePlacement = 'anchored' | 'outOfView' | 'noPosition'

export interface MessageMapBubbleProps {
	message: MapBubbleText & {
		id: string
		urgent: boolean
		createdAt: Date | string
		writtenAt?: Date | string | null
		capturedAt: Date | string | null
	}
	assetName: string | undefined
	placement: BubblePlacement
	othersCount: number
	// The bar's state: a fresh `cycle` restarts it, `elapsedMs` places it, `held` pauses it.
	cycle: number
	elapsedMs: number
	held: boolean
	onHold: () => void
	onRelease: () => void
	onClose: () => void
	// Absent when the viewer can't open or answer the fil (public link, Observateur).
	onOpenThread?: () => void
	onReply?: () => void
}

function prefersReducedMotion(): boolean {
	return (
		typeof window !== 'undefined' &&
		!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
	)
}

// Hover or keyboard focus anywhere in the bubble holds it; leaving both releases it.
function useHoldWhileActive(onHold: () => void, onRelease: () => void) {
	const [hovered, setHovered] = useState(false)
	const [focused, setFocused] = useState(false)
	const active = hovered || focused
	const heldRef = useRef(false)
	const callbacks = useRef({ onHold, onRelease })
	callbacks.current = { onHold, onRelease }
	useEffect(() => {
		if (active === heldRef.current) return
		heldRef.current = active
		if (active) callbacks.current.onHold()
		else callbacks.current.onRelease()
	}, [active])
	// A bubble that moves (docked ↔ anchored) remounts: the old one lets go.
	useEffect(
		() => () => {
			if (heldRef.current) callbacks.current.onRelease()
		},
		[],
	)
	return {
		active,
		handlers: {
			onMouseEnter: () => setHovered(true),
			onMouseLeave: () => setHovered(false),
			onFocus: () => setFocused(true),
			onBlur: (event: FocusEvent<HTMLElement>) => {
				if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false)
			},
		},
	}
}

// The bubble a field message opens on the PC map: Moyen and time, two
// lines of text, a bar that fills over 10 s. Hover or focus stops the time and shows the
// croix and « Répondre ». Announced without taking the focus (`<output>`: role "status").
export function MessageMapBubble(props: MessageMapBubbleProps) {
	const { t, i18n } = useTranslation()
	const { message, assetName, placement, othersCount, onOpenThread, onReply } = props
	const timeSuffix = formatMapBubbleSuffix(message, placement, t, i18n.language)
	const { active, handlers } = useHoldWhileActive(props.onHold, props.onRelease)

	return (
		<output
			data-testid="message-map-bubble"
			className="relative block w-58 overflow-hidden rounded-lg bg-background text-foreground shadow-lg"
			{...handlers}
		>
			<div className="flex gap-2 px-3 pt-2 pb-3">
				<MapBubbleThumbnail attachments={message.attachments} />
				<div className="flex min-w-0 flex-1 flex-col gap-1">
					<div className="flex items-baseline gap-2 text-xs">
						<span className="min-w-0 flex-1 truncate">
							<span className="font-semibold">
								{assetName ?? t('workspace.messages.unknownMoyen')}
							</span>
							{othersCount > 0 && (
								<span className="text-muted-foreground">
									{' · '}
									{t('workspace.messages.othersCount', { count: othersCount })}
								</span>
							)}
						</span>
						<span className="shrink-0 text-muted-foreground">
							<MessageTime receivedAt={message.createdAt} writtenAt={message.writtenAt} />
							{timeSuffix}
						</span>
						{active && (
							<button
								type="button"
								aria-label={t('workspace.messages.close')}
								onClick={props.onClose}
								className="relative -mr-1.5 flex size-6 shrink-0 items-center justify-center self-center rounded text-muted-foreground after:absolute after:-inset-2.5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
							>
								<X className="size-3.5" aria-hidden />
							</button>
						)}
					</div>
					{message.urgent && <UrgentTag />}
					{onOpenThread ? (
						<button
							type="button"
							onClick={onOpenThread}
							className="line-clamp-2 rounded text-left text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
						>
							<MapBubbleBody message={message} />
						</button>
					) : (
						<p className="line-clamp-2 text-sm">
							<MapBubbleBody message={message} />
						</p>
					)}
					{active && onReply && (
						<button
							type="button"
							onClick={onReply}
							className="flex min-h-6 items-center gap-1 self-start rounded font-medium text-primary text-xs hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
						>
							<Reply className="size-3.5" aria-hidden />
							{t('workspace.messages.reply')}
						</button>
					)}
				</div>
			</div>
			<div className="absolute inset-x-0 bottom-0 h-[3px] bg-primary/15">
				<div
					key={props.cycle}
					data-testid="message-map-bubble-progress"
					className="h-full origin-left bg-primary"
					style={{
						animationName: 'message-bubble-progress',
						animationDuration: `${BUBBLE_DURATION_MS}ms`,
						animationDelay: `-${Math.max(0, props.elapsedMs)}ms`,
						animationFillMode: 'both',
						animationTimingFunction: prefersReducedMotion() ? 'steps(10, end)' : 'linear',
						animationPlayState: props.held ? 'paused' : 'running',
					}}
				/>
			</div>
		</output>
	)
}
