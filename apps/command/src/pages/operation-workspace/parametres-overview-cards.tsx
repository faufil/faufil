import { ChevronRight, type LucideIcon } from 'lucide-react'

import { cn } from '@/lib/utils'

import { ParametresLink } from './parametres-link'
import type { ParametresSection } from './parametres-sections'

// The overview's cards, one per section, on the desktop.
const TONES = {
	primary: 'bg-primary/12 text-primary',
	danger: 'bg-destructive/12 text-destructive',
	warning: 'bg-warning/20 text-warning-foreground',
	neutral: 'bg-muted text-muted-foreground',
}

export interface OverviewCard {
	section: ParametresSection
	title: string
	icon: LucideIcon
	tone: keyof typeof TONES
	lines: string[]
	warning?: string
}

export function CardGrid({ operationId, cards }: { operationId: string; cards: OverviewCard[] }) {
	return (
		<div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
			{cards.map(({ section, title, icon: Icon, tone, lines, warning }) => (
				<ParametresLink
					key={section}
					operationId={operationId}
					section={section}
					className="flex items-start gap-3.5 rounded-xl border bg-card p-4 text-left transition-colors hover:bg-muted"
				>
					<span
						className={cn(
							'flex size-9.5 shrink-0 items-center justify-center rounded-lg',
							TONES[tone],
						)}
					>
						<Icon aria-hidden="true" className="size-5" />
					</span>
					<span className="flex min-w-0 flex-1 flex-col text-xs text-muted-foreground">
						<span className="mb-0.5 text-[15px] font-semibold text-foreground">{title}</span>
						{warning && <span className="text-amber-900 dark:text-amber-300">{warning}</span>}
						{lines.map((line) => (
							<span key={line}>{line}</span>
						))}
					</span>
					<ChevronRight aria-hidden="true" className="size-4.5 shrink-0 text-muted-foreground" />
				</ParametresLink>
			))}
		</div>
	)
}
