import { useQuery } from '@tanstack/react-query'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { useTRPC } from '@/lib/trpc'
import { formatMegabytes } from '../organization-workspace/consumption-parts'

// Card (mockup admin-03): what the Organisation stores,
// from the same calculation as its Consommation page. Numbers only.
export function OrganizationSpaceCard({ organizationId }: { organizationId: string }) {
	const { t, i18n } = useTranslation()
	const titleId = useId()
	const trpc = useTRPC()
	const { data } = useQuery(
		trpc.instanceAdmin.getOrganizationConsumption.queryOptions({ organizationId }),
	)
	const key = 'instanceAdmin.organizations.detail.space'
	const mb = (bytes: number) => formatMegabytes(bytes, i18n.language)

	const lines = data
		? [
				{
					key: 'files',
					value:
						data.limitBytes === null
							? mb(data.totals.totalBytes)
							: t(`${key}.ofLimit`, {
									used: mb(data.totals.totalBytes),
									limit: mb(data.limitBytes),
								}),
				},
				{ key: 'participants', value: data.peopleCount },
				{ key: 'assets', value: data.totals.assets },
				{ key: 'messages', value: data.totals.messages },
			]
		: []

	return (
		<section
			aria-labelledby={titleId}
			className="flex flex-col gap-3 rounded-xl border bg-card p-5"
		>
			<h2 id={titleId} className="font-semibold">
				{t(`${key}.title`)}
			</h2>
			<dl className="flex flex-col divide-y border-t text-sm">
				{lines.map((line) => (
					<div key={line.key} className="flex justify-between gap-4 py-2">
						<dt className="text-muted-foreground">{t(`${key}.${line.key}`)}</dt>
						<dd className="tabular-nums">{line.value}</dd>
					</div>
				))}
			</dl>
		</section>
	)
}
