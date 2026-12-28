import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

// Personnes: « Tous », « Personnes », « Agents », each with its count.
export type MemberKind = 'all' | 'people' | 'agents'

const KINDS: readonly MemberKind[] = ['all', 'people', 'agents']

export function filterByKind<T extends { isAgent: boolean }>(members: T[], kind: MemberKind): T[] {
	if (kind === 'all') return members
	return members.filter((member) => member.isAgent === (kind === 'agents'))
}

export function MemberKindFilter({
	members,
	value,
	onChange,
}: {
	members: { isAgent: boolean }[]
	value: MemberKind
	onChange: (kind: MemberKind) => void
}) {
	const { t } = useTranslation()
	return (
		<fieldset
			className="flex items-center gap-2"
			aria-label={t('organizationMembers.filter.label')}
		>
			{KINDS.map((kind) => (
				// A filter reads, it writes nothing: radios, not buttons (organization-detail-page.test).
				<label
					key={kind}
					className={cn(
						'flex h-8 cursor-pointer items-center rounded-full border border-border px-3 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
						value === kind ? 'border-transparent bg-primary/12 text-primary' : 'hover:bg-muted',
					)}
				>
					<input
						type="radio"
						name="member-kind"
						className="sr-only"
						checked={value === kind}
						onChange={() => onChange(kind)}
					/>
					{t(`organizationMembers.filter.${kind}`)}{' '}
					<span className="tabular-nums">{filterByKind(members, kind).length}</span>
				</label>
			))}
		</fieldset>
	)
}
