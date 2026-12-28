import { ChevronRight, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import { ParametresLink } from '../parametres-link'
import type { PendingSetup } from '../parametres-pending'
import { PENDING_SECTION } from '../parametres-pending-setup'
import type { ParametresSection } from '../parametres-sections'

export interface PhoneOverviewEntry {
	section: ParametresSection
	title: string
	icon: LucideIcon
	lines: string[]
	warning?: string
}

// The order of design-refs/2557 (15-parametres): the Operation first, then who and what, then
// what the field may do, then the catalogs.
const PHONE_ORDER: ParametresSection[] = [
	'general',
	'zone',
	'participants',
	'moyens',
	'autorisations',
	'securite',
	'types-moyens',
	'faux-moyens',
]

/** The overview's cards in the phone's order. */
export function phoneOverviewOrder<T extends { section: ParametresSection }>(entries: T[]): T[] {
	return [...entries].sort(
		(a, b) => PHONE_ORDER.indexOf(a.section) - PHONE_ORDER.indexOf(b.section),
	)
}

// « À régler », one block per missing point, its button under the text.
function PhonePendingSetup({
	operationId,
	pending,
}: {
	operationId: string
	pending: PendingSetup[]
}) {
	const { t } = useTranslation()
	if (pending.length === 0) return null
	return (
		<section aria-label={t('workspace.parametres.overview.pending.title')}>
			<ul className="flex flex-col gap-3">
				{pending.map((id) => (
					<li key={id} className="flex flex-col items-start gap-3 rounded-xl bg-muted p-4">
						<span className="flex flex-col">
							<span className="text-base font-semibold">
								{t(`workspace.parametres.overview.pending.${id}.title`)}
							</span>
							<span className="text-sm">
								{t(`workspace.parametres.overview.pending.${id}.hint`)}
							</span>
						</span>
						<Button variant="outline" className="bg-background text-foreground" asChild>
							<ParametresLink operationId={operationId} section={PENDING_SECTION[id]}>
								{t(`workspace.parametres.overview.pending.${id}.action`)}
							</ParametresLink>
						</Button>
					</li>
				))}
			</ul>
		</section>
	)
}

// Paramètres on a phone opens on this list; a line opens its section full screen.
export function PhoneParametresOverview({
	operationId,
	pending,
	entries,
}: {
	operationId: string
	pending: PendingSetup[]
	entries: PhoneOverviewEntry[]
}) {
	return (
		<div className="flex flex-col gap-4 pt-2">
			<PhonePendingSetup operationId={operationId} pending={pending} />
			<ul className="-mx-4 border-t">
				{phoneOverviewOrder(entries).map(({ section, title, icon: Icon, lines, warning }) => (
					<li key={section}>
						<ParametresLink
							operationId={operationId}
							section={section}
							className="flex min-h-14 items-center gap-4 border-b px-4 py-3 text-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:bg-muted"
						>
							<Icon className="size-6 shrink-0" aria-hidden="true" />
							<span className="flex min-w-0 flex-1 flex-col">
								<span className="text-base">{title}</span>
								{warning && (
									<span className="text-sm text-amber-900 dark:text-amber-300">{warning}</span>
								)}
								<span className="text-sm text-muted-foreground">{lines.join(' · ')}</span>
							</span>
							<ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
						</ParametresLink>
					</li>
				))}
			</ul>
		</div>
	)
}
