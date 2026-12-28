import { type AttributionSegment, attributionPlainText } from '@/lib/map-attribution-html'

// One truncated line; links stay clickable, full text in the tooltip.
// The strip takes the pointer itself (it is one small line at the bottom-left)
// so the tooltip shows even when no segment is a link, e.g. the IGN or satellite
// basemaps, whose attribution is plain text.
export function MapAttributionLine({ segments }: { segments: AttributionSegment[] }) {
	if (segments.length === 0) return null
	return (
		<div
			title={attributionPlainText(segments)}
			className="absolute bottom-0 left-0 z-30 max-w-full truncate bg-card/95 px-1.5 py-0.5 text-[10px] text-muted-foreground"
		>
			{segments.map((segment, index) =>
				segment.href ? (
					<a
						// biome-ignore lint/suspicious/noArrayIndexKey: static, order-stable list rebuilt as a whole
						key={index}
						href={segment.href}
						target="_blank"
						rel="noopener noreferrer"
						className="underline-offset-2 hover:underline"
					>
						{segment.text}
					</a>
				) : (
					// biome-ignore lint/suspicious/noArrayIndexKey: static, order-stable list rebuilt as a whole
					<span key={index}>{segment.text}</span>
				),
			)}
		</div>
	)
}
