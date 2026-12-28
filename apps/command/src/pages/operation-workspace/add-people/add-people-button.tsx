import { UserPlus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

export interface AddPeopleTrigger {
	open: boolean
	onOpen: (trigger: HTMLElement) => void
}

// The header's `user-plus`, for an Admin or an Éditeur.
export function AddPeopleButton({
	trigger,
	compact,
}: { trigger: AddPeopleTrigger; compact: boolean }) {
	const { t } = useTranslation()
	return (
		<Button
			variant="outline"
			size={compact ? 'icon-xs' : 'icon-sm'}
			aria-expanded={trigger.open}
			aria-label={t('workspace.addPeople.title')}
			title={t('workspace.addPeople.title')}
			onClick={(event) => trigger.onOpen(event.currentTarget)}
		>
			<UserPlus />
		</Button>
	)
}
