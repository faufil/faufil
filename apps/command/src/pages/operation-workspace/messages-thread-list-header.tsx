import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

// The thread list's title and its "Non lus" toggle (the count in words is gone).
export function MessagesThreadListHeader({
	unreadOnly,
	onUnreadOnlyChange,
}: {
	unreadOnly: boolean
	onUnreadOnlyChange: (unreadOnly: boolean) => void
}) {
	const { t } = useTranslation()
	return (
		<div className="flex items-center justify-between gap-2 border-b px-3 py-2">
			<h3 className="text-sm font-semibold">{t('workspace.tabs.messages')}</h3>
			<Button
				size="sm"
				variant="outline"
				aria-pressed={unreadOnly}
				onClick={() => onUnreadOnlyChange(!unreadOnly)}
				className={cn('h-7 rounded-full px-3 text-xs', unreadOnly && 'bg-accent')}
			>
				{t('workspace.messages.unreadFilter')}
			</Button>
		</div>
	)
}
