import { Bot } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

export const AGENT_TONE = 'bg-amber-500/15 text-amber-900 dark:text-amber-200'

// Wherever a member is listed, an Agent (non-human account) wears
// this badge so nobody mistakes it for a person.
export function AgentBadge() {
	const { t } = useTranslation()
	return (
		<Badge
			variant="outline"
			className={cn('gap-1 border-transparent', AGENT_TONE)}
			title={t('common.agent.badgeHint')}
		>
			<Bot aria-hidden className="size-3" />
			{t('common.agent.badge')}
		</Badge>
	)
}
