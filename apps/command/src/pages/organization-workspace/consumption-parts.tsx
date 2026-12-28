// The pieces of the Consommation page: sizes in megabytes, the Photos/PDF/Calques bar.

// « 303,6 Mo », « 0 Mo »: one unit for the whole page, so the column reads down.
export function formatMegabytes(bytes: number, language: string): string {
	const unit = language.startsWith('fr') ? 'Mo' : 'MB'
	const value = new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(
		bytes / (1024 * 1024),
	)
	return `${value} ${unit}`
}

export const STORAGE_PARTS = [
	{ key: 'photosBytes', label: 'photos', color: 'bg-primary' },
	{ key: 'pdfBytes', label: 'pdfs', color: 'bg-sky-500' },
	{ key: 'layersBytes', label: 'layers', color: 'bg-amber-500' },
] as const

export type StorageBytes = Record<(typeof STORAGE_PARTS)[number]['key'], number>

// The three parts side by side, out of `scaleBytes` (the trial's limit, or the total itself).
// Decorative: the legend or the figure next to it says the same in text.
export function StorageBar({
	bytes,
	scaleBytes,
	className,
}: {
	bytes: StorageBytes
	scaleBytes: number
	className: string
}) {
	if (scaleBytes <= 0) return null
	return (
		<div
			aria-hidden="true"
			className={`flex gap-0.5 overflow-hidden rounded-full bg-muted ${className}`}
		>
			{STORAGE_PARTS.map((part) =>
				bytes[part.key] > 0 ? (
					<div
						key={part.key}
						className={part.color}
						style={{ width: `${Math.min(100, (bytes[part.key] / scaleBytes) * 100)}%` }}
					/>
				) : null,
			)}
		</div>
	)
}
