import { DEFAULT_RETENTION_WINDOW_DAYS, RETENTION_WINDOW_DAYS_BOUNDS } from '@faufil/domain'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
	SettingRowLayout,
	parseSettingNumber,
	settingErrorMessage,
	useSettingSave,
} from '@/components/setting-row'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

import { formatRetention, retentionDaysSchema, retentionOptions } from './retention-durations'
import { RetentionShortenDialog, type RetentionShortening } from './retention-shorten-dialog'

type OrganizationRow = NonNullable<RouterOutputs['organization']['get']>

const OTHER = 'other'

// « Anonymiser après la clôture ». Retention is never off (`null` is the
// 180-day default, and stays shown as such). A longer window saves at once; a shorter one asks
// first, with the number of closed Operations the next sweep would anonymize. Nothing is sent
// until the value changes, so going through the page with the keyboard saves nothing.
export function RetentionPolicyRow({ organization }: { organization: OrganizationRow }) {
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const selectId = useId()
	const customId = useId()
	const errorId = useId()
	const save = useSettingSave()
	const isAdmin = organization.myRole === 'ADMIN'
	const current = organization.retentionWindowDays ?? DEFAULT_RETENTION_WINDOW_DAYS

	const [custom, setCustom] = useState(false)
	const [draft, setDraft] = useState(String(current))
	const [shortening, setShortening] = useState<RetentionShortening | null>(null)
	// The value being checked or confirmed: leaving the field as the dialog opens does not
	// ask a second time.
	const proposed = useRef<number | null>(null)

	const update = useMutation(
		trpc.organization.updateRetentionPolicy.mutationOptions({
			meta: { suppressErrorToast: true },
			onSuccess: () =>
				queryClient.invalidateQueries({
					queryKey: trpc.organization.get.queryKey({ id: organization.id }),
				}),
		}),
	)

	async function persist(days: number) {
		const saved = await save.run(() =>
			// The default is stored as `null`, so it follows DEFAULT_RETENTION_WINDOW_DAYS.
			update.mutateAsync({
				id: organization.id,
				retentionWindowDays: days === DEFAULT_RETENTION_WINDOW_DAYS ? null : days,
			}),
		)
		if (saved) setCustom(false)
		proposed.current = null
	}

	async function propose(days: number) {
		if (days === proposed.current) return
		if (days === current) return save.clear()
		proposed.current = days
		if (days > current) return persist(days)
		try {
			const { operationCount } = await queryClient.fetchQuery({
				...trpc.organization.retentionPreview.queryOptions({
					id: organization.id,
					retentionWindowDays: days,
				}),
				staleTime: 0,
				meta: { suppressErrorToast: true },
			})
			// A later choice made while this count was loading wins.
			if (proposed.current !== days) return
			setShortening({ from: current, to: days, operationCount })
		} catch (error) {
			proposed.current = null
			save.fail(settingErrorMessage(error, t))
		}
	}

	function commitCustom() {
		const days = parseSettingNumber(draft, retentionDaysSchema)
		if (days !== null) return void propose(days)
		const format = (n: number) => n.toLocaleString(i18n.language)
		save.fail(
			t('common.setting.range', {
				min: format(RETENTION_WINDOW_DAYS_BOUNDS.min),
				max: format(RETENTION_WINDOW_DAYS_BOUNDS.max),
				unit: t('organizations.retention.daysUnit'),
			}),
		)
	}

	function keep() {
		setShortening(null)
		setDraft(String(current))
		proposed.current = null
	}

	// The dialog stays open, its button disabled, until the saved value is back: the list
	// never shows the old value in between.
	async function confirm() {
		if (!shortening) return
		await persist(shortening.to)
		setShortening(null)
	}

	const shown = shortening?.to ?? current
	const invalid = save.state.kind === 'error'
	const describedBy = invalid ? errorId : undefined

	return (
		<>
			<SettingRowLayout
				label={t('organizations.retention.windowLabel')}
				labelFor={selectId}
				description={t('organizations.retention.description')}
				errorId={errorId}
				state={save.state}
				className="px-4"
				control={
					<span className="flex items-center gap-2">
						{custom && (
							<span className="flex items-center gap-2">
								<Input
									id={customId}
									inputMode="numeric"
									value={draft}
									disabled={!isAdmin}
									aria-label={t('organizations.retention.customLabel')}
									aria-invalid={invalid}
									aria-describedby={describedBy}
									onChange={(event) => setDraft(event.target.value)}
									onBlur={commitCustom}
									onKeyDown={(event) => {
										if (event.key === 'Enter') commitCustom()
									}}
									className="w-[72px] text-right"
								/>
								<span className="text-sm text-muted-foreground">
									{t('organizations.retention.daysUnit')}
								</span>
							</span>
						)}
						<Select
							id={selectId}
							value={custom && !shortening ? OTHER : String(shown)}
							disabled={!isAdmin}
							title={isAdmin ? undefined : t('common.insufficientRole')}
							aria-describedby={custom ? undefined : describedBy}
							onChange={(event) => {
								if (event.target.value === OTHER) {
									setCustom(true)
									setDraft(String(current))
									return
								}
								setCustom(false)
								void propose(Number(event.target.value))
							}}
							className="h-9 w-40"
						>
							{retentionOptions(current, shortening?.to ?? null).map((days) => (
								<option key={days} value={days}>
									{formatRetention(days, t)}
								</option>
							))}
							<option value={OTHER}>{t('organizations.retention.other')}</option>
						</Select>
					</span>
				}
			/>
			<RetentionShortenDialog
				shortening={shortening}
				isPending={update.isPending}
				onKeep={keep}
				onConfirm={() => void confirm()}
			/>
		</>
	)
}
