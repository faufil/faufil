import { Link } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

// The action of the Organisations and Invitations pages: it opens the invitation
// dialog, which lives on Invitations.
export function InviteOrganizationAction() {
	const { t } = useTranslation()
	return (
		<Button asChild>
			<Link to="/instance-admin/organizations/invitations" search={{ create: true }}>
				<Plus />
				{t('instanceAdmin.organizations.inviteAction')}
			</Link>
		</Button>
	)
}
