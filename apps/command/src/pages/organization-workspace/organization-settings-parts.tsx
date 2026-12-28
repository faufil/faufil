import { PageTitle } from '@/components/page-title'

export { OrganizationDangerZone, organizationDeletionLosses } from './organization-danger-zone'

// The pieces of the Identité (org-05) and Sécurité et données (org-06)
// pages, apart from their panels (file-size ratchet).

export function SettingsPageHead({ title, subtitle }: { title: string; subtitle: string }) {
	return (
		<div className="flex flex-col gap-1">
			<PageTitle title={title} />
			<p className="text-sm text-muted-foreground">{subtitle}</p>
		</div>
	)
}
