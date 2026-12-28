import { TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

// Step 2 of « Nouveau routage »: the Moyens left out, then the POI left over, each with
// its reason.
export function WarningBox({
	title,
	entries,
}: {
	title: string
	entries: { key: string; name: string; reason: string }[]
}) {
	const { t } = useTranslation()
	if (entries.length === 0) return null
	return (
		<div className="rounded-lg border border-amber-500/50 bg-amber-500/10 px-2.5 py-2">
			<h4 className="flex items-center gap-1.5 font-medium">
				<TriangleAlert className="size-4" aria-hidden="true" />
				{title}
			</h4>
			<ul>
				{entries.map((entry) => (
					<li key={entry.key}>
						{t('workspace.routing.distribution.withReason', {
							name: entry.name,
							reason: entry.reason,
						})}
					</li>
				))}
			</ul>
		</div>
	)
}
