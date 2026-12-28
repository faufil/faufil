import { logEntryKindSchema, logEntryTargetTypeSchema } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import { fromDateTimeLocalValue, toDateTimeLocalValue } from '@/lib/datetime-local'
import { cn } from '@/lib/utils'

import { LEVELS, LEVEL_DOT } from './journal-entry-row'
import { type JournalFilterState, toggleInArray } from './journal-filter'

const KINDS = logEntryKindSchema.options
const TARGET_TYPES = logEntryTargetTypeSchema.options

// The four axes, shared by this menu and the phone's filter window.
export function JournalFilterFields({
	state,
	onChange,
}: {
	state: JournalFilterState
	onChange: (next: JournalFilterState) => void
}) {
	const { t } = useTranslation()
	return (
		<>
			<FilterSection title={t('workspace.journal.filter.sections.level')}>
				{LEVELS.map((level) => (
					<FilterCheckbox
						key={level}
						checked={state.levels.includes(level)}
						onChange={() => onChange({ ...state, levels: toggleInArray(state.levels, level) })}
					>
						<span className={cn('size-2 rounded-full', LEVEL_DOT[level])} />
						{t(`workspace.journal.level.${level}`)}
					</FilterCheckbox>
				))}
				<FilterCheckbox
					checked={state.includeNoLevel}
					onChange={() => onChange({ ...state, includeNoLevel: !state.includeNoLevel })}
				>
					{t('workspace.journal.filter.noLevel')}
				</FilterCheckbox>
			</FilterSection>

			<FilterSection title={t('workspace.journal.filter.sections.nature')}>
				{KINDS.map((kind) => (
					<FilterCheckbox
						key={kind}
						checked={state.kinds.includes(kind)}
						onChange={() => onChange({ ...state, kinds: toggleInArray(state.kinds, kind) })}
					>
						{t(`workspace.journal.kind.${kind}`)}
					</FilterCheckbox>
				))}
			</FilterSection>

			<FilterSection title={t('workspace.journal.filter.sections.target')}>
				{TARGET_TYPES.map((targetType) => (
					<FilterCheckbox
						key={targetType}
						checked={state.targetTypes.includes(targetType)}
						onChange={() =>
							onChange({
								...state,
								targetTypes: toggleInArray(state.targetTypes, targetType),
							})
						}
					>
						{t(`workspace.journal.targetType.${targetType}`)}
					</FilterCheckbox>
				))}
				<FilterCheckbox
					checked={state.includeNoTarget}
					onChange={() => onChange({ ...state, includeNoTarget: !state.includeNoTarget })}
				>
					{t('workspace.journal.filter.noTarget')}
				</FilterCheckbox>
			</FilterSection>

			<FilterSection title={t('workspace.journal.filter.sections.period')}>
				<div className="flex flex-col gap-1.5">
					<div className="flex items-center gap-2 text-sm">
						<label htmlFor="journal-filter-from" className="w-6 shrink-0 text-muted-foreground">
							{t('workspace.journal.filter.from')}
						</label>
						<Input
							id="journal-filter-from"
							type="datetime-local"
							className="h-7 text-xs"
							value={state.from ? toDateTimeLocalValue(state.from) : ''}
							onChange={(event) =>
								onChange({ ...state, from: fromDateTimeLocalValue(event.target.value) })
							}
						/>
					</div>
					<div className="flex items-center gap-2 text-sm">
						<label htmlFor="journal-filter-to" className="w-6 shrink-0 text-muted-foreground">
							{t('workspace.journal.filter.to')}
						</label>
						<Input
							id="journal-filter-to"
							type="datetime-local"
							className="h-7 text-xs"
							value={state.to ? toDateTimeLocalValue(state.to) : ''}
							onChange={(event) =>
								onChange({ ...state, to: fromDateTimeLocalValue(event.target.value) })
							}
						/>
					</div>
				</div>
			</FilterSection>
		</>
	)
}

function FilterSection({ title, children }: { title: string; children: React.ReactNode }) {
	return (
		<div className="flex flex-col gap-1">
			<span className="text-[0.7rem] font-medium uppercase tracking-wide text-muted-foreground">
				{title}
			</span>
			<div className="flex flex-col gap-1">{children}</div>
		</div>
	)
}

function FilterCheckbox({
	checked,
	onChange,
	children,
}: {
	checked: boolean
	onChange: () => void
	children: React.ReactNode
}) {
	return (
		<label className="flex items-center gap-2 text-sm">
			<input
				type="checkbox"
				checked={checked}
				onChange={onChange}
				className="size-3.5 rounded border-input accent-primary"
			/>
			{children}
		</label>
	)
}
