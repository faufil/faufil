import type { ReactNode } from 'react'

import { PageTitle } from '@/components/page-title'

// The head of an Organisation page: its title, one line of subtitle, its action on the
// right (the same as Personnes and the Modèles pages).
export function OrganizationPageHead({
	title,
	subtitle,
	action,
}: {
	title: string
	subtitle: string
	action?: ReactNode
}) {
	return (
		<div className="flex flex-wrap items-center justify-between gap-4">
			<div className="flex flex-col gap-1">
				<PageTitle title={title} />
				<p className="text-sm text-muted-foreground">{subtitle}</p>
			</div>
			{action}
		</div>
	)
}
