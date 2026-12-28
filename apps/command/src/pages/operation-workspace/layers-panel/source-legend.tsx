import { ChevronDown, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

// The published legend of a Source raster, folded under a « Légende »
// button. Shown by the Calques tab (selected source) and by the map's floating
// window. Nothing at all when the source has no legend.
export function SourceLegend({
	name,
	legendUrl,
	indent,
}: {
	name: string
	legendUrl: string | null
	// Left padding in px, to line up with the row above.
	indent: number
}) {
	const { t } = useTranslation()
	const [open, setOpen] = useState(false)
	// Keyed on the address, so a corrected address gets a fresh attempt.
	const [failedUrl, setFailedUrl] = useState<string | null>(null)
	if (!legendUrl) return null
	const Chevron = open ? ChevronDown : ChevronRight

	return (
		<div className="flex flex-col gap-1 pb-1 pr-3" style={{ paddingLeft: indent }}>
			<button
				type="button"
				aria-expanded={open}
				aria-label={t('workspace.layersPanel.row.legendOf', { name })}
				className="flex w-fit items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
				onClick={() => setOpen((value) => !value)}
			>
				<Chevron className="size-3.5" />
				{t('workspace.layersPanel.row.legend')}
			</button>
			{open &&
				(failedUrl === legendUrl ? (
					<p className="text-xs text-muted-foreground">
						{t('workspace.layersPanel.row.legendUnavailable')}
					</p>
				) : (
					<img
						src={legendUrl}
						alt={name}
						className="max-h-64 w-full rounded border bg-white object-contain object-left"
						onError={() => setFailedUrl(legendUrl)}
					/>
				))}
		</div>
	)
}
