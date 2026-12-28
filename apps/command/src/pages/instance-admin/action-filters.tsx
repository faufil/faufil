import { logEntryKindSchema, logEntryLevelSchema } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import {
	ACTIONS_PERIODS,
	type ActionsFilterState,
	type ActionsPeriod,
} from '@/lib/instance-actions-filter'

import { InlineSelect } from './inline-select'

const key = 'instanceAdmin.recentActions'

interface Props {
	state: ActionsFilterState
	set: (patch: Partial<ActionsFilterState>) => void
}

// (mockup admin-10) — Type, Gravité and Période of Journal, Actions.
export function ActionsFilterSelects({ state, set }: Props) {
	const { t } = useTranslation()
	return (
		<>
			<InlineSelect
				label={t(`${key}.filterKind`)}
				value={state.kind}
				onChange={(kind) => set({ kind })}
				options={[
					['', t(`${key}.allKinds`)],
					...logEntryKindSchema.options.map((v) => [v, t(`workspace.journal.kind.${v}`)] as const),
				]}
			/>
			<InlineSelect
				label={t(`${key}.filterLevel`)}
				value={state.level}
				onChange={(level) => set({ level })}
				options={[
					['', t(`${key}.allLevels`)],
					...logEntryLevelSchema.options.map(
						(v) => [v, t(`workspace.journal.level.${v}`)] as const,
					),
				]}
			/>
			<InlineSelect
				label={t(`${key}.filterPeriod`)}
				value={state.period}
				onChange={(period) => set({ period: period as ActionsPeriod })}
				options={ACTIONS_PERIODS.map((v) => [v, t(`${key}.period.${v}`)] as const)}
			/>
		</>
	)
}

// « Masquer les connexions », checked by default.
export function HideSessionsToggle({ state, set }: Props) {
	const { t } = useTranslation()
	return (
		<label className="flex items-center gap-2 text-sm">
			<input
				type="checkbox"
				className="size-4 accent-primary"
				checked={state.hideSessions}
				onChange={(event) => set({ hideSessions: event.target.checked })}
			/>
			{t(`${key}.hideSessions`)}
		</label>
	)
}
