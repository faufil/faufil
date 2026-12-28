import type { ReactNode } from 'react'

import { HelpHint } from '@/components/ui/help-hint'

// (mockup agents-14) — the title of an « Accès externes » list, its « ? » and its
// creation button.
export function AccessHeader({
	title,
	help,
	action,
}: {
	title: string
	help: string
	action: ReactNode
}) {
	return (
		<header className="flex flex-wrap items-center justify-between gap-3">
			<h2 className="flex items-center gap-1.5 text-lg font-semibold">
				{title}
				<HelpHint i18nKey={help} />
			</h2>
			{action}
		</header>
	)
}
