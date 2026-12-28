import { Check, CircleAlert } from 'lucide-react'
import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { z } from 'zod'

import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { getTrpcErrorCode, resolveErrorToastKey } from '@/lib/query-error-handling'
import { cn } from '@/lib/utils'

import { useOptimisticSwitch } from './use-optimistic-switch'

// The rules every setting follows (docs/design-refs/2280-parametrage, 10-regles-communes):
// it saves on its own, « Enregistré » shows next to it once the server answers, a refused value
// stays in the field with the reason under it, and the control keeps the focus throughout. The
// mutation behind `onSave` should carry `meta: { suppressErrorToast: true }`: the reason is
// written here, under the setting.

export const SAVED_VISIBLE_MS = 2500

export type SettingSaveState =
	| { kind: 'idle' }
	| { kind: 'saved' }
	| { kind: 'error'; message: string }

// A FORBIDDEN keeps its own copy; anything else (500, no network) asks to check the connection.
export function settingErrorMessage(error: unknown, t: (key: string) => string): string {
	return t(resolveErrorToastKey(getTrpcErrorCode(error), 'common.setting.notSaved', error))
}

// One setting's save cycle: `run` awaits the save, then shows « Enregistré » for a moment, or
// the reason it failed. Resolves to whether it was saved.
export function useSettingSave() {
	const { t } = useTranslation()
	const [state, setState] = useState<SettingSaveState>({ kind: 'idle' })
	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
	useEffect(() => () => clearTimeout(timer.current), [])

	const run = useCallback(
		async (task: () => Promise<unknown>): Promise<boolean> => {
			clearTimeout(timer.current)
			try {
				await task()
				setState({ kind: 'saved' })
				timer.current = setTimeout(() => setState({ kind: 'idle' }), SAVED_VISIBLE_MS)
				return true
			} catch (error) {
				setState({ kind: 'error', message: settingErrorMessage(error, t) })
				return false
			}
		},
		[t],
	)
	const fail = useCallback((message: string) => {
		clearTimeout(timer.current)
		setState({ kind: 'error', message })
	}, [])
	const clear = useCallback(() => {
		clearTimeout(timer.current)
		setState({ kind: 'idle' })
	}, [])

	return { state, run, fail, clear }
}

// « Enregistré », in a live region that is always there so a screen reader announces it.
export function SavedIndicator({ state }: { state: SettingSaveState }) {
	const { t } = useTranslation()
	return (
		<output className="flex items-center gap-1 text-xs font-medium text-primary">
			{state.kind === 'saved' && (
				<>
					<Check className="size-3.5" aria-hidden="true" />
					{t('common.setting.saved')}
				</>
			)}
		</output>
	)
}

export function SettingError({ id, state }: { id: string; state: SettingSaveState }) {
	if (state.kind !== 'error') return null
	return (
		<p id={id} className="flex items-center gap-1.5 text-xs text-destructive">
			<CircleAlert className="size-3.5 shrink-0" aria-hidden="true" />
			{state.message}
		</p>
	)
}

export function SettingRowLayout({
	label,
	labelFor,
	description,
	errorId,
	state,
	control,
	className,
}: {
	label: string
	labelFor?: string
	description?: ReactNode
	errorId: string
	state: SettingSaveState
	control: ReactNode
	className?: string
}) {
	return (
		<div className={cn('flex items-center justify-between gap-4 py-3.5', className)}>
			<div className="flex min-w-0 flex-col gap-0.5">
				<label htmlFor={labelFor} className="text-sm font-medium">
					{label}
				</label>
				{description && <span className="text-sm text-muted-foreground">{description}</span>}
				<SettingError id={errorId} state={state} />
			</div>
			<div className="flex shrink-0 items-center gap-3">
				<SavedIndicator state={state} />
				{control}
			</div>
		</div>
	)
}

// The bounds a z.number() schema carries, for « Entre 1 et 1 440 min. ».
function schemaBounds(schema: z.ZodNumber) {
	return { min: schema.minValue ?? 0, max: schema.maxValue ?? Number.MAX_SAFE_INTEGER }
}

const WHOLE_NUMBER = /^-?\d+$/

// The value typed, or null when it is not a whole number within the schema's bounds. « 12,5 »,
// « 12.5 » and an empty field are refused, never rounded.
export function parseSettingNumber(draft: string, schema: z.ZodNumber): number | null {
	const trimmed = draft.trim()
	if (!WHOLE_NUMBER.test(trimmed)) return null
	const parsed = schema.safeParse(Number(trimmed))
	return parsed.success ? parsed.data : null
}

export function NumberSettingRow({
	label,
	description,
	value,
	schema,
	unit,
	disabled,
	onSave,
}: {
	label: string
	description?: ReactNode
	value: number
	schema: z.ZodNumber
	unit: string
	disabled: boolean
	onSave: (value: number) => Promise<unknown>
}) {
	const { t, i18n } = useTranslation()
	const inputId = useId()
	const errorId = useId()
	const save = useSettingSave()
	const [draft, setDraft] = useState(String(value))
	// The value last sent, so Enter then leaving the field sends it once, before the saved
	// value has come back from the server.
	const sent = useRef<number | null>(null)
	useEffect(() => {
		setDraft(String(value))
		sent.current = null
	}, [value])

	function commit() {
		const next = parseSettingNumber(draft, schema)
		if (next === null) {
			const { min, max } = schemaBounds(schema)
			const format = (n: number) => n.toLocaleString(i18n.language)
			return save.fail(t('common.setting.range', { min: format(min), max: format(max), unit }))
		}
		if (next === sent.current) return
		if (next === value) return save.clear()
		sent.current = next
		void save
			.run(() => onSave(next))
			.then((saved) => {
				if (!saved) sent.current = null
			})
	}

	const invalid = save.state.kind === 'error'
	return (
		<SettingRowLayout
			label={label}
			labelFor={inputId}
			description={description}
			errorId={errorId}
			state={save.state}
			control={
				<span className="flex items-center gap-2">
					<Input
						id={inputId}
						inputMode="numeric"
						value={draft}
						disabled={disabled}
						aria-invalid={invalid}
						aria-describedby={invalid ? errorId : undefined}
						onChange={(event) => setDraft(event.target.value)}
						onBlur={commit}
						onKeyDown={(event) => {
							if (event.key === 'Enter') commit()
						}}
						className="w-[72px] text-right"
					/>
					<span className="w-5 text-sm text-muted-foreground">{unit}</span>
				</span>
			}
		/>
	)
}

export function SwitchSettingRow({
	label,
	description,
	checked,
	disabled,
	onSave,
	className,
}: {
	label: string
	description?: ReactNode
	checked: boolean
	disabled: boolean
	onSave: (checked: boolean) => Promise<unknown>
	className?: string
}) {
	const switchId = useId()
	const errorId = useId()
	const save = useSettingSave()
	const { shown, toggle } = useOptimisticSwitch(checked, (next) => save.run(() => onSave(next)))

	const invalid = save.state.kind === 'error'
	return (
		<SettingRowLayout
			label={label}
			labelFor={switchId}
			description={description}
			errorId={errorId}
			state={save.state}
			className={className}
			control={
				<Switch
					id={switchId}
					checked={shown}
					disabled={disabled}
					aria-describedby={invalid ? errorId : undefined}
					onCheckedChange={(next) => void toggle(next)}
				/>
			}
		/>
	)
}
