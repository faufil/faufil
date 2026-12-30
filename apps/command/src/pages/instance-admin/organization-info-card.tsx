import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import type { RouterOutputs } from '@/lib/trpc'

import { AdminPersonAvatar } from './admin-person'

type Detail = NonNullable<RouterOutputs['instanceAdmin']['getOrganization']>

// « Informations » on an Organisation's fiche: its tag, its creation date and the person whose
// invitation created it.
export function OrganizationInfoCard({ organization }: { organization: Detail }) {
	const { t, i18n } = useTranslation()
	const titleId = useId()
	const key = 'instanceAdmin.organizations.detail.info'
	const invite = organization.provisioningInvites.find((row) => row.status === 'used')
	const inviter = invite?.createdByName ?? invite?.createdByEmail
	const createdAt = new Date(organization.createdAt).toLocaleDateString(i18n.language, {
		dateStyle: 'long',
	})

	return (
		<section
			aria-labelledby={titleId}
			className="flex flex-col gap-3 rounded-xl border bg-card p-5"
		>
			<h2 id={titleId} className="font-semibold">
				{t(`${key}.title`)}
			</h2>
			<dl className="flex flex-col divide-y border-t text-sm">
				<div className="flex justify-between gap-4 py-2">
					<dt className="text-muted-foreground">{t(`${key}.tag`)}</dt>
					<dd>{organization.tag}</dd>
				</div>
				<div className="flex justify-between gap-4 py-2">
					<dt className="text-muted-foreground">{t(`${key}.createdAt`)}</dt>
					<dd>{createdAt}</dd>
				</div>
				{invite && inviter && (
					<div className="flex justify-between gap-4 py-2">
						<dt className="text-muted-foreground">{t(`${key}.invitedBy`)}</dt>
						<dd className="flex min-w-0 items-center gap-2">
							<AdminPersonAvatar name={inviter} image={invite.createdByImage} size={24} />
							<span className="truncate">{inviter}</span>
						</dd>
					</div>
				)}
			</dl>
		</section>
	)
}
