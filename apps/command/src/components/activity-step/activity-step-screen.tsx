import type { FormEventHandler } from 'react'
import { useTranslation } from 'react-i18next'

import { AuthLayout } from '@/components/auth-layout'

import { ActivityPicker } from './activity-picker'
import { ActivityStepFooter } from './activity-step-footer'
import type { useCreationSteps } from './use-creation-steps'

// Step 2 of the two pre-authentication creation screens (the account created from an
// invitation, /setup): maquette docs/design-refs/2348-activites, planches 01 à 03.
export function ActivityStepScreen({
	steps,
	onSubmit,
	isSubmitting,
	serverError,
}: {
	steps: ReturnType<typeof useCreationSteps>
	onSubmit: FormEventHandler<HTMLFormElement>
	isSubmitting: boolean
	serverError: string | null
}) {
	const { t } = useTranslation()
	return (
		<AuthLayout
			wide
			stepLabel={t('activityStep.step', { step: 2 })}
			title={t('activityStep.title')}
			titleRef={steps.titleRef}
			subtitle={<p className="text-sm text-muted-foreground">{t('activityStep.subtitle')}</p>}
		>
			<form className="flex flex-col gap-6" onSubmit={onSubmit} noValidate>
				<ActivityPicker value={steps.activity} onChange={steps.setActivity} locale={steps.locale} />
				{serverError && (
					<p role="alert" className="text-sm text-destructive">
						{serverError}
					</p>
				)}
				<ActivityStepFooter onBack={() => steps.goTo(1)} isSubmitting={isSubmitting} />
			</form>
		</AuthLayout>
	)
}
