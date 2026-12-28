import { useLocation } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { ParametresNavEntry } from './parametres-nav-entry'
import { PARAMETRES_GROUPS, type ParametresSection } from './parametres-sections'

interface ParametresNavProps {
	operationId: string
	// "Faux moyens" only exists on a TRAINING operation, for a manager.
	showFauxMoyens?: boolean
	counts?: Partial<Record<ParametresSection, number>>
}

// The active entry is derived from the current route, not a local state, so the highlight
// can't diverge; each entry is a link. Icons only under `lg` (768 px is desktop).
export function ParametresNav({
	operationId,
	showFauxMoyens = false,
	counts = {},
}: ParametresNavProps) {
	const { t } = useTranslation()
	const activeSegment = useLocation({ select: (l) => l.pathname.split('/').pop() })

	return (
		<nav
			aria-label={t('workspace.tabs.parametres')}
			className="flex w-14 shrink-0 flex-col gap-0.5 overflow-y-auto border-r bg-sidebar p-2 py-4 lg:w-59 lg:p-3"
		>
			{PARAMETRES_GROUPS.filter((group) => showFauxMoyens || group.id !== 'exercise').map(
				(group) => (
					<div key={group.id ?? 'top'} className="flex flex-col gap-0.5">
						{group.id && (
							<>
								<hr className="my-2 lg:hidden" />
								<span className="font-heading hidden px-2.5 pt-3.5 pb-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase lg:block">
									{t(`workspace.parametres.navGroups.${group.id}`)}
								</span>
							</>
						)}
						{group.sections.map((section) => (
							<ParametresNavEntry
								key={section}
								operationId={operationId}
								section={section}
								active={activeSegment === section}
								count={counts[section]}
							/>
						))}
					</div>
				),
			)}
		</nav>
	)
}
