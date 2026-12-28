import { ageDuration } from '@faufil/domain'
import { formatDuration } from '@faufil/i18n'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

import { type SheetAction, SheetSectionAction } from './sheet-section-action'

type Translate = (key: string, options?: Record<string, unknown>) => string

// The building blocks of a Moyen's sheet (maquette 2203, captures 03, 10 à 15).

export function SheetSection({
	title,
	action,
	trailing,
	children,
}: {
	title: string
	action?: SheetAction | null
	// Instead of a text action: an icon button beside the title.
	trailing?: ReactNode
	children: ReactNode
}) {
	return (
		<section aria-label={title} className="border-b px-4 py-3">
			<div className="mb-1.5 flex items-center justify-between gap-2">
				<h3 className="text-sm font-semibold">{title}</h3>
				{action && <SheetSectionAction action={action} />}
				{trailing}
			</div>
			{children}
		</section>
	)
}

export function SheetFacts({ children }: { children: ReactNode }) {
	return <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-sm">{children}</dl>
}

export function SheetFact({
	label,
	children,
	valueClassName,
}: {
	label: string
	children: ReactNode
	valueClassName?: string
}) {
	return (
		<>
			<dt className="text-muted-foreground">{label}</dt>
			<dd className={cn('flex items-center justify-end gap-1 text-right', valueClassName)}>
				{children}
			</dd>
		</>
	)
}

// « 45 min », « 1 h 18 »: a Trajet's length keeps its minutes past the hour.
export function tripDurationLabel(t: Translate, seconds: number): string {
	const minutes = Math.max(0, Math.round(seconds / 60))
	if (minutes < 60 || minutes % 60 === 0) return formatDuration(t, ageDuration(minutes * 60))
	return t('workspace.assetSheet.hoursMinutes', {
		hours: Math.floor(minutes / 60),
		minutes: String(minutes % 60).padStart(2, '0'),
	})
}
