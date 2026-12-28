import type { OperationRole } from '@faufil/domain'
import { CircleHelp } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { HELP_LEARN_MORE_URL } from '@/lib/docs-links'
import { helpTriggerProps } from '@/lib/use-help-trigger'
import { cn } from '@/lib/utils'

import { OPERATION_ROLE_ORDER } from './operation-members-filter'

// The role pill colors of design-refs/1602 (op-02), shared by the table's role select
// and this hint.
export const OPERATION_ROLE_TONE: Record<OperationRole, string> = {
	ADMIN: 'bg-primary/12 text-primary',
	EDITOR: 'bg-blue-500/15 text-blue-700 dark:text-blue-400',
	MEMBER: 'bg-muted text-foreground',
	ACTEUR: 'bg-amber-500/20 text-amber-800 dark:text-amber-300',
	OBSERVER: 'border border-border bg-transparent text-foreground',
}

// The role select of the Personnes table, drawn as a colored pill (op-02),
// like the Organisation's Personnes table.
export function operationRoleSelectClass(role: OperationRole): string {
	return cn(
		'h-7 w-fit rounded-full border-0 px-3 font-medium disabled:opacity-100',
		OPERATION_ROLE_TONE[role],
	)
}

// The single "?" of the Rôle column header: one short line per role, in
// place of one hint per row.
export function OperationRolesHint() {
	const { t } = useTranslation()
	const learnMoreHref = HELP_LEARN_MORE_URL['operationMembers.rolesHint']
	const title = t('operationMembers.rolesHint.title')

	return (
		<Popover>
			<PopoverTrigger asChild>
				<button
					type="button"
					aria-label={title}
					className="inline-flex size-4 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
					{...helpTriggerProps}
				>
					<CircleHelp className="size-4" aria-hidden="true" />
				</button>
			</PopoverTrigger>
			<PopoverContent className="w-auto max-w-sm">
				<p className="text-sm font-semibold text-foreground">{title}</p>
				<dl className="mt-2 flex flex-col gap-1.5 text-sm">
					{OPERATION_ROLE_ORDER.map((role) => (
						<div key={role} className="flex items-center gap-2.5">
							<dt
								className={cn(
									'w-fit rounded-full px-2.5 py-0.5 text-xs font-medium',
									OPERATION_ROLE_TONE[role],
								)}
							>
								{t(`operationMembers.role.${role}`)}
							</dt>
							<dd className="text-muted-foreground">{t(`operationMembers.rolesHint.${role}`)}</dd>
						</div>
					))}
				</dl>
				{learnMoreHref && (
					<a
						href={learnMoreHref}
						target="_blank"
						rel="noreferrer"
						className="mt-3 block border-t border-border pt-2 text-sm text-primary underline-offset-2 hover:underline"
					>
						{t('common.learnMore')}
					</a>
				)}
			</PopoverContent>
		</Popover>
	)
}
