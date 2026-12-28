import { Card, CardContent } from '@/components/ui/card'

// Building blocks of Serveur, Santé, one card per figure.
export const MB = 1_000_000

export const mb = (bytes: number | null) =>
	bytes === null ? '–' : Math.round(bytes / MB).toLocaleString()
export const gb = (bytes: number | null, locale?: string) =>
	bytes === null ? '–' : (bytes / 1000 / MB).toLocaleString(locale, { maximumFractionDigits: 1 })
export const percent = (part: number | null, whole: number | null) =>
	part === null || !whole ? '–' : `${Math.round((part / whole) * 100)} %`

// (mockup admin-11) — a title, the current value on the right, then the curve.
export function CurveCard({
	testId,
	title,
	value,
	children,
}: {
	testId: string
	title: string
	value: string
	children: React.ReactNode
}) {
	return (
		<Card data-testid={testId} className="py-4">
			<CardContent className="flex flex-col gap-2 px-4">
				<div className="flex items-baseline justify-between gap-3 text-sm">
					<h3 className="font-semibold">{title}</h3>
					<span className="tabular-nums text-muted-foreground">{value}</span>
				</div>
				{children}
			</CardContent>
		</Card>
	)
}
