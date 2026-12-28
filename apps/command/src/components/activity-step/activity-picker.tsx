import { ACTIVITIES, type Activity, type ActivityId, type ActivityLocale } from '@faufil/domain'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { ICON_COMPONENTS } from '@/components/icon-picker'
import { cn } from '@/lib/utils'

import { ActivityPreview } from './activity-preview'

// The Activity choice of the three creation screens: one native radio group (arrows
// change the Activity, Tab leaves it), the catalogue's groups as headings, and the chosen
// Activity's Types beside it. On a phone the Types open under the chosen Activity instead.
export function ActivityPicker({
	value,
	onChange,
	locale,
}: {
	value: ActivityId
	onChange: (activity: ActivityId) => void
	locale: ActivityLocale
}) {
	const { t } = useTranslation()
	const name = useId()
	const chosen = ACTIVITIES.find((activity) => activity.id === value) ?? ACTIVITIES[0]

	return (
		<div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
			<div role="radiogroup" aria-label={t('activityStep.groupLabel')} className="flex flex-col">
				{ACTIVITIES.map((activity, index) => {
					const group = activity.group?.[locale]
					const startsGroup = group && group !== ACTIVITIES[index - 1]?.group?.[locale]
					return (
						<div key={activity.id} className="flex flex-col">
							{startsGroup && (
								<p className="px-3 pt-4 pb-1 text-xs font-medium text-muted-foreground">{group}</p>
							)}
							<ActivityOption
								activity={activity}
								name={name}
								locale={locale}
								checked={activity.id === chosen?.id}
								onChange={onChange}
							/>
						</div>
					)
				})}
			</div>
			{chosen && (
				<ActivityPreview
					activity={chosen}
					locale={locale}
					showTitle
					className="hidden self-start rounded-xl bg-muted p-6 md:flex"
				/>
			)}
			{/* One announcement per change, whichever of the two previews is on screen. */}
			<p aria-live="polite" className="sr-only">
				{chosen && t('activityStep.previewLabel', { name: chosen.name[locale] })}
			</p>
		</div>
	)
}

function ActivityOption({
	activity,
	name,
	locale,
	checked,
	onChange,
}: {
	activity: Activity
	name: string
	locale: ActivityLocale
	checked: boolean
	onChange: (activity: ActivityId) => void
}) {
	const id = `${name}-${activity.id}`
	const Icon = ICON_COMPONENTS[activity.icon] ?? ICON_COMPONENTS.MapPin
	return (
		<div
			className={cn(
				'rounded-lg border-2',
				checked ? 'border-primary bg-primary/10' : 'border-transparent',
			)}
		>
			<label htmlFor={id} className="flex cursor-pointer items-center gap-3 px-3 py-2">
				<input
					id={id}
					type="radio"
					name={name}
					value={activity.id}
					checked={checked}
					onChange={() => onChange(activity.id)}
					aria-labelledby={`${id}-name`}
					aria-describedby={`${id}-description`}
					className="size-4 shrink-0 accent-primary"
				/>
				<Icon aria-hidden="true" className="size-5 shrink-0" />
				<span className="flex min-w-0 flex-col">
					<span id={`${id}-name`} className="text-sm font-semibold">
						{activity.name[locale]}
					</span>
					<span
						id={`${id}-description`}
						className={cn('text-xs', checked ? 'text-primary' : 'text-muted-foreground')}
					>
						{activity.description[locale]}
					</span>
				</span>
			</label>
			{checked && (
				<ActivityPreview
					activity={activity}
					locale={locale}
					showTitle={false}
					className="mx-2 mb-2 rounded-md bg-card p-4 md:hidden"
				/>
			)}
		</div>
	)
}
