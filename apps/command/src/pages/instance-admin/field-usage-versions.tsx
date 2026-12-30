import { useTranslation } from 'react-i18next'

import { Card } from '@/components/ui/card'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

const key = 'instanceAdmin.supervision.usage'

// « Versions de l'app » on the Terrain page (mockup admin-08): one bar per version, as long as
// its share of the most used one, with the number of people.
export function FieldUsageVersions({
	versions,
}: { versions: { version: string; count: number }[] }) {
	const { t } = useTranslation()
	const most = versions[0]?.count ?? 1
	return (
		<Card data-testid="field-usage-versions" className="gap-2 px-5 py-4">
			<HelpLabel label={t(`${key}.versions`)} help={[t(`${key}.oldVersions`)]} />
			{versions.length === 0 && <p className="text-sm">{t(`${key}.versionsEmpty`)}</p>}
			<ul className="flex flex-col gap-1.5 text-sm">
				{versions.map((row) => (
					<li key={row.version} className="grid grid-cols-[4rem_1fr_2rem] items-center gap-2">
						<span className="truncate tabular-nums">{row.version}</span>
						<span aria-hidden className="h-1.5 rounded-full bg-muted">
							<span
								className="block h-full rounded-full bg-primary"
								style={{ width: `${(row.count / most) * 100}%` }}
							/>
						</span>
						<span className="text-right tabular-nums">
							<span className="sr-only">{t(`${key}.versionPeople`, { count: row.count })}</span>
							<span aria-hidden>{row.count}</span>
						</span>
					</li>
				))}
			</ul>
		</Card>
	)
}

// A tile title whose detail opens in a tooltip.
export function HelpLabel({ label, help }: { label: string; help: string[] }) {
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				{/* biome-ignore lint/a11y/noNoninteractiveTabindex: focusable so the keyboard reaches the tooltip */}
				<span tabIndex={0} className="w-fit cursor-help text-sm text-muted-foreground">
					{label}
				</span>
			</TooltipTrigger>
			<TooltipContent>
				{help.map((line) => (
					<p key={line}>{line}</p>
				))}
			</TooltipContent>
		</Tooltip>
	)
}
