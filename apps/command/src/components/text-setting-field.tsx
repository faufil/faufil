import { type ReactNode, useEffect, useId, useRef, useState } from 'react'
import type { z } from 'zod'

import { SavedIndicator, SettingError, useSettingSave } from '@/components/setting-row'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

// A text setting, the name of an Operation or an Organization, under the common rules
// of settings: it saves on leaving the field or with Enter, « Enregistré » shows by the label,
// and a refused value stays in the field with the reason under it. The schema trims, so
// « Alpha  » saves as « Alpha » and a name made of spaces is refused before any request.
// The mutation behind `onSave` should carry `meta: { suppressErrorToast: true }`.
export function TextSettingField({
	label,
	help,
	value,
	schema,
	disabled,
	onSave,
	className,
	inputClassName,
}: {
	label: string
	// A `HelpHint`, beside the label and not inside it.
	help?: ReactNode
	value: string
	schema: z.ZodType<string, z.ZodTypeDef, string>
	disabled: boolean
	onSave: (value: string) => Promise<unknown>
	className?: string
	inputClassName?: string
}) {
	const inputId = useId()
	const errorId = useId()
	const save = useSettingSave()
	const [draft, setDraft] = useState(value)
	// The value last sent, so Enter then leaving the field sends it once.
	const sent = useRef<string | null>(null)
	useEffect(() => {
		setDraft(value)
		sent.current = null
	}, [value])

	function commit() {
		const parsed = schema.safeParse(draft)
		if (!parsed.success) {
			return save.fail(parsed.error.issues[0]?.message ?? '')
		}
		const next = parsed.data
		if (next === sent.current) return
		// Unchanged: drop the spaces typed, and a reason shown, but keep « Enregistré » showing
		// when Enter saved it and the field is then left.
		if (next === value) {
			setDraft(value)
			if (save.state.kind === 'error') save.clear()
			return
		}
		sent.current = next
		void save
			.run(() => onSave(next))
			.then((saved) => {
				if (!saved) sent.current = null
			})
	}

	const invalid = save.state.kind === 'error'
	return (
		<div className={cn('flex flex-col gap-1.5', className)}>
			<div className="flex items-center justify-between gap-3">
				<span className="flex items-center gap-1">
					<label htmlFor={inputId} className="text-sm font-medium">
						{label}
					</label>
					{help}
				</span>
				<SavedIndicator state={save.state} />
			</div>
			<Input
				id={inputId}
				value={draft}
				disabled={disabled}
				aria-invalid={invalid}
				aria-describedby={invalid ? errorId : undefined}
				onChange={(event) => setDraft(event.target.value)}
				onBlur={commit}
				onKeyDown={(event) => {
					if (event.key === 'Enter') commit()
				}}
				className={inputClassName}
			/>
			<SettingError id={errorId} state={save.state} />
		</div>
	)
}
