import { useTranslation } from 'react-i18next'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

import { ParametresLink } from './parametres-link'
import { PARAMETRES_ICONS, type ParametresSection } from './parametres-sections'

// A link (a section opens in a new tab), `aria-current` on the current one. Under
// `md` only the icon shows; the label stays the accessible name and shows in a tooltip there.
export function ParametresNavEntry({
	operationId,
	section,
	active,
	count,
}: {
	operationId: string
	section: ParametresSection
	active: boolean
	count: number | undefined
}) {
	const { t } = useTranslation()
	const Icon = PARAMETRES_ICONS[section]
	const label = t(`workspace.parametres.tabs.${section}`)
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<ParametresLink
					operationId={operationId}
					section={section}
					aria-current={active ? 'page' : undefined}
					className={cn(
						'flex items-center justify-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors lg:justify-start',
						active ? 'bg-primary/12 font-medium text-primary' : 'text-foreground hover:bg-muted',
					)}
				>
					<Icon
						aria-hidden="true"
						className={cn('size-4 shrink-0', !active && 'text-muted-foreground')}
					/>
					<span className="sr-only lg:not-sr-only lg:min-w-0 lg:flex-1">{label}</span>
					{count !== undefined && (
						<span className="hidden text-xs text-muted-foreground lg:inline">{count}</span>
					)}
				</ParametresLink>
			</TooltipTrigger>
			<TooltipContent side="right" className="lg:hidden">
				{label}
			</TooltipContent>
		</Tooltip>
	)
}
