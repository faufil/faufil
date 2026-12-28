import type { LogEntryFilter } from '@faufil/domain'
import { logEntryKindSchema, logEntryLevelSchema } from '@faufil/domain'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { fromDateTimeLocalValue, toDateTimeLocalValue } from '@/lib/datetime-local'

// The kind/level/period filter of an Operation's full Journal
// (instance-operation-journal-page.tsx; Journal, Actions has its own):
// the exact `logEntryFilterSchema` axes the issue names explicitly
// ("mêmes filtres que la lecture normale — kind, level, période"), so the
// state shape, its translation to a `LogEntryFilter`, and the controls
// themselves live in one place instead of two near-identical copies.
export interface JournalFilterState {
	kind: string
	level: string
	from: Date | null
	to: Date | null
}

export const EMPTY_JOURNAL_FILTER_STATE: JournalFilterState = {
	kind: '',
	level: '',
	from: null,
	to: null,
}

export function useJournalFilterState() {
	return useState<JournalFilterState>(EMPTY_JOURNAL_FILTER_STATE)
}

// `undefined` when every axis is untouched — matches `buildFilterCondition`'s own
// "an all-empty filter behaves as if absent" contract, so an unfiltered screen
// queries exactly as it would with no filter object at all.
export function toInstanceJournalFilter(state: JournalFilterState): LogEntryFilter | undefined {
	if (!state.kind && !state.level && !state.from && !state.to) return undefined
	return {
		kinds: state.kind ? [logEntryKindSchema.parse(state.kind)] : undefined,
		levels: state.level ? [logEntryLevelSchema.parse(state.level)] : undefined,
		from: state.from ?? undefined,
		to: state.to ?? undefined,
	}
}

export function JournalFilterControls({
	idPrefix,
	i18nPrefix,
	state,
	onChange,
}: {
	idPrefix: string
	i18nPrefix: 'instanceAdmin.journal'
	state: JournalFilterState
	onChange: (next: JournalFilterState) => void
}) {
	const { t } = useTranslation()
	return (
		<div className="flex flex-wrap gap-3">
			<label htmlFor={`${idPrefix}-kind`} className="flex flex-col gap-1 text-sm">
				<span className="text-muted-foreground">{t(`${i18nPrefix}.filterKind`)}</span>
				<Select
					id={`${idPrefix}-kind`}
					value={state.kind}
					onChange={(e) => onChange({ ...state, kind: e.target.value })}
					className="min-w-40"
				>
					<option value="">{t(`${i18nPrefix}.allKinds`)}</option>
					{logEntryKindSchema.options.map((kind) => (
						<option key={kind} value={kind}>
							{t(`workspace.journal.kind.${kind}`)}
						</option>
					))}
				</Select>
			</label>
			<label htmlFor={`${idPrefix}-level`} className="flex flex-col gap-1 text-sm">
				<span className="text-muted-foreground">{t(`${i18nPrefix}.filterLevel`)}</span>
				<Select
					id={`${idPrefix}-level`}
					value={state.level}
					onChange={(e) => onChange({ ...state, level: e.target.value })}
					className="min-w-40"
				>
					<option value="">{t(`${i18nPrefix}.allLevels`)}</option>
					{logEntryLevelSchema.options.map((level) => (
						<option key={level} value={level}>
							{t(`workspace.journal.level.${level}`)}
						</option>
					))}
				</Select>
			</label>
			<label htmlFor={`${idPrefix}-from`} className="flex flex-col gap-1 text-sm">
				<span className="text-muted-foreground">{t(`${i18nPrefix}.filterFrom`)}</span>
				<Input
					id={`${idPrefix}-from`}
					type="datetime-local"
					className="w-52"
					value={state.from ? toDateTimeLocalValue(state.from) : ''}
					onChange={(e) => onChange({ ...state, from: fromDateTimeLocalValue(e.target.value) })}
				/>
			</label>
			<label htmlFor={`${idPrefix}-to`} className="flex flex-col gap-1 text-sm">
				<span className="text-muted-foreground">{t(`${i18nPrefix}.filterTo`)}</span>
				<Input
					id={`${idPrefix}-to`}
					type="datetime-local"
					className="w-52"
					value={state.to ? toDateTimeLocalValue(state.to) : ''}
					onChange={(e) => onChange({ ...state, to: fromDateTimeLocalValue(e.target.value) })}
				/>
			</label>
		</div>
	)
}
