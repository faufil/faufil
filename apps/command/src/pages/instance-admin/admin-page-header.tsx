import type { ReactNode } from 'react'

import { HelpHint } from '@/components/ui/help-hint'

// The title of an instance administration page: its `h1`, the number next to it
// when the page has one, an optional « ? » and the page's action on the right.
export function AdminPageHeader({
	title,
	count,
	help,
	action,
}: {
	title: ReactNode
	count?: ReactNode
	help?: string
	action?: ReactNode
}) {
	return (
		<header className="flex flex-wrap items-center justify-between gap-3">
			<div className="flex min-w-0 items-baseline gap-2">
				<h1 className="font-heading min-w-0 text-2xl font-semibold break-words">{title}</h1>
				{count !== undefined && count !== null && (
					<span className="shrink-0 text-base text-muted-foreground tabular-nums">{count}</span>
				)}
				{help && <HelpHint i18nKey={help} className="self-center" />}
			</div>
			{action}
		</header>
	)
}
