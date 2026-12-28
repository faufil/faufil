import { useTranslation } from 'react-i18next'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

const key = 'instanceAdmin.audit'

// The action in plain words, its code in a tooltip. A code with no label yet (a new
// action written before its text) shows as is.
export function AuditActionCell({ action }: { action: string }) {
	const { t, i18n } = useTranslation()
	const labelKey = `${key}.actions.${action}`
	const label = i18n.exists(labelKey) ? t(labelKey, { returnObjects: true }) : null
	if (typeof label !== 'string') {
		return <span className="whitespace-nowrap font-mono text-xs">{action}</span>
	}
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<span className="whitespace-nowrap">{label}</span>
			</TooltipTrigger>
			<TooltipContent className="font-mono">{action}</TooltipContent>
		</Tooltip>
	)
}
