import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { useTRPC } from '@/lib/trpc'

import { AdminPersonAvatar, NAME_LINK } from './admin-person'

const key = 'instanceAdmin.supervision.absentees'
// Below three characters the server refuses the search: too many accounts would match.
const MIN_QUERY = 3

// Under « Trackers en service », the accounts the search finds that have no Tracker in
// service, with the first reason that applies and the Operation it is about. Without it, a
// phone could be connected and absent from the list without the page saying why.
export function FieldAbsentees({ search }: { search: string }) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const headingId = useId()
	const q = search.trim()
	const { data } = useQuery(
		trpc.instanceAdmin.searchFieldAbsentees.queryOptions(
			{ q },
			{ enabled: q.length >= MIN_QUERY, placeholderData: keepPreviousData },
		),
	)
	if (q.length < MIN_QUERY || !data || data.length === 0) return null

	return (
		<section aria-labelledby={headingId} className="flex flex-col gap-2">
			<h3 id={headingId} className="font-semibold">
				{t(`${key}.title`)}
			</h3>
			<ul className="divide-y rounded-xl border bg-card text-sm">
				{data.map((row) => (
					<li key={row.userId} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5">
						<span className="flex min-w-48 items-center gap-2">
							<AdminPersonAvatar name={row.name} image={row.image} size={24} />
							<Link
								to="/instance-admin/users/$userId"
								params={{ userId: row.userId }}
								className={NAME_LINK}
							>
								{row.name}
							</Link>
						</span>
						<span>{t(`${key}.reason.${row.reason}`)}</span>
						{row.operation && (
							<Link
								to="/instance-admin/operations/$operationId"
								params={{ operationId: row.operation.id }}
								className="truncate text-muted-foreground hover:underline"
							>
								{row.operation.name}
							</Link>
						)}
					</li>
				))}
			</ul>
		</section>
	)
}
