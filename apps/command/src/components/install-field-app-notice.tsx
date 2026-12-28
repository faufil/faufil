import { buildFieldAppInstallUrl } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import { FieldAppInstallLink } from '@/components/field-app-install-link'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'

// The two invitation acceptance pages are the one screen an invitee
// opens themself, from their own phone, at the exact moment they're wondering
// what to install: everywhere else that already says so (the invitation
// emails, the Organization Members panel, the Operation Join Link section)
// is something they'd have to go back to. `prominent` (Operation invitations,
// where App Terrain is the likely primary app) reuses FieldAppInstallLink's
// full copy/QR affordance inside an Alert; `subtle` (Organization
// invitations, where the invitee may never leave App PC) is a single inline
// link — same `buildFieldAppInstallUrl()`, less real estate.
export function InstallFieldAppNotice({ variant }: { variant: 'prominent' | 'subtle' }) {
	const { t } = useTranslation()

	if (variant === 'subtle') {
		return (
			<div className="flex flex-col gap-1">
				<p className="text-sm text-muted-foreground">
					{t('invitations.installFieldApp.organizationBody')}
				</p>
				<Button asChild variant="link" size="sm" className="h-auto w-fit p-0">
					<a href={buildFieldAppInstallUrl()}>{t('invitations.installFieldApp.linkLabel')}</a>
				</Button>
			</div>
		)
	}

	return (
		<Alert className="flex flex-col gap-2 text-left">
			<p className="font-medium">{t('invitations.installFieldApp.operationTitle')}</p>
			<p className="text-sm text-muted-foreground">
				{t('invitations.installFieldApp.operationBody')}
			</p>
			<FieldAppInstallLink />
		</Alert>
	)
}
