import { callingCountryOptions, splitE164, toE164 } from '@faufil/domain'
import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SavedIndicator, SettingError, useSettingSave } from '@/components/setting-row'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { cn } from '@/lib/utils'

const DEFAULT_COUNTRY = 'FR'

// « 639981234 » as « 6 39 98 12 34 » for a French number; any other stays as typed.
function displayNational(country: string, national: string): string {
	if (country !== 'FR' || !/^\d{9}$/.test(national)) return national
	return `${national[0]} ${national.slice(1).replace(/(\d{2})(?=\d)/g, '$1 ')}`
}

function draftOf(value: string | null, picked: string) {
	if (!value) return { country: picked, national: '' }
	const { country, national } = splitE164(value, picked)
	return { country, national: displayNational(country, national) }
}

// (§10): a phone number as a country, then the number as written at home,
// saved in E.164 like every setting field: on leaving the field, with Enter, or when the
// country changes. An empty field removes the number. The mutation behind `onSave` should carry
// `meta: { suppressErrorToast: true }`: the reason is written under the field.
export function PhoneNumberField({
	label,
	help,
	value,
	disabled,
	onSave,
	className,
}: {
	label: string
	help?: ReactNode
	value: string | null
	disabled: boolean
	onSave: (value: string | null) => Promise<unknown>
	className?: string
}) {
	const { t, i18n } = useTranslation()
	const inputId = useId()
	const errorId = useId()
	const save = useSettingSave()
	const countries = useMemo(() => callingCountryOptions(i18n.language), [i18n.language])
	const [draft, setDraft] = useState(() => draftOf(value, DEFAULT_COUNTRY))
	// The value last sent, so Enter then leaving the field sends it once.
	const sent = useRef<string | null | undefined>(undefined)
	// Only a new saved value resets the fields; the country picked stays when it fits.
	useEffect(() => {
		setDraft((current) => draftOf(value, current.country))
		sent.current = undefined
	}, [value])

	function commit(next = draft) {
		let e164: string | null = null
		if (next.national.trim() !== '') {
			const result = toE164(next.country, next.national)
			if (!result.ok) return save.fail(t(`phoneNumber.${result.reason}`))
			e164 = result.e164
		}
		if (e164 === sent.current) return
		if (e164 === value) return save.state.kind === 'error' ? save.clear() : undefined
		sent.current = e164
		void save
			.run(() => onSave(e164))
			.then((saved) => {
				if (!saved) sent.current = undefined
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
			<div className="flex gap-2">
				<Select
					aria-label={t('phoneNumber.country')}
					value={draft.country}
					disabled={disabled}
					className="h-10 w-36 shrink-0"
					onChange={(event) => {
						const next = { ...draft, country: event.target.value }
						setDraft(next)
						if (next.national.trim() !== '') commit(next)
					}}
				>
					{countries.map((option) => (
						<option key={option.country} value={option.country}>
							{`${option.name} +${option.callingCode}`}
						</option>
					))}
				</Select>
				<Input
					id={inputId}
					type="tel"
					autoComplete="tel-national"
					value={draft.national}
					disabled={disabled}
					aria-invalid={invalid}
					aria-describedby={invalid ? errorId : undefined}
					className="h-10"
					onChange={(event) => setDraft({ ...draft, national: event.target.value })}
					onBlur={() => commit()}
					onKeyDown={(event) => {
						if (event.key === 'Enter') commit()
					}}
				/>
			</div>
			<SettingError id={errorId} state={save.state} />
		</div>
	)
}
