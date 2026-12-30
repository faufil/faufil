import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Card } from '@/components/ui/card'
import type { RouterOutputs } from '@/lib/trpc'

import { formatAgo } from './admin-pills'

type Detail = NonNullable<RouterOutputs['instanceAdmin']['getUser']>

// « Compte » on a person's fiche, under « Appareils » and drawn like it: whether the e-mail is
// verified, when the account was created and when they last signed in.
export function UserAccountCard({ user }: { user: Detail }) {
	const { t, i18n } = useTranslation()
	const titleId = useId()
	const key = 'instanceAdmin.users.detail.account'
	const rows = [
		{
			label: t(`${key}.email`),
			value: t(user.emailVerified ? `${key}.verified` : `${key}.unverified`),
		},
		{
			label: t(`${key}.createdAt`),
			value: new Date(user.createdAt).toLocaleDateString(i18n.language, { dateStyle: 'long' }),
		},
		{
			label: t(`${key}.lastSession`),
			value: formatAgo(t, user.lastSessionAt, 'instanceAdmin.users.never'),
		},
	]

	return (
		<Card>
			{/* A section, so « Compte » names the region; same spacing as CardContent. */}
			<section aria-labelledby={titleId} className="flex flex-col gap-3 px-(--card-spacing)">
				<h2 id={titleId} className="border-b pb-3 font-semibold">
					{t(`${key}.title`)}
				</h2>
				<dl className="flex flex-col divide-y text-sm">
					{rows.map((row) => (
						<div key={row.label} className="flex justify-between gap-4 py-2 first:pt-0 last:pb-0">
							<dt className="text-muted-foreground">{row.label}</dt>
							<dd>{row.value}</dd>
						</div>
					))}
				</dl>
			</section>
		</Card>
	)
}
