import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { FeedbackButton } from '@/components/feedback-button'
import { PageTitle } from '@/components/page-title'
import { buttonVariants } from '@/components/ui/button'
import { authClient } from '@/lib/auth-client'
import { DOCS_BASE_URL } from '@/lib/docs-links'
import { cn } from '@/lib/utils'

// The Opérations page of a `TRIAL` Organization, before its first Operation
// and once they are all closed (design-refs/1962-essai-24h, 04-accueil and 09-apres).
// No Organization data goes into these links.
export const TRIAL_DOCS_URL = `${DOCS_BASE_URL}/apres/cloture-et-donnees#fin-dune-opération-dessai`
export const CONTACT_MAILTO = 'mailto:hello@faufil.org?subject=Continuer%20avec%20Faufil'
export const PARTNER_MAILTO = 'mailto:hello@faufil.org?subject=Devenir%20partenaire%20de%20Faufil'
// The self-hosting guide is still hidden on docs.faufil.org (`_auto-hebergement`): its
// card stays away until the page is published and its address goes here.
export const SELF_HOSTING_GUIDE_URL: string | null = null

const linkClass = 'text-sm font-medium text-primary underline underline-offset-4'

function Step({
	number,
	title,
	text,
	action,
}: {
	number: number
	title: string
	text: string
	action: ReactNode
}) {
	return (
		<li className="flex flex-wrap items-center gap-4 border-b p-5 last:border-b-0">
			<span
				aria-hidden="true"
				className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary"
			>
				{number}
			</span>
			<div className="flex min-w-0 flex-1 basis-64 flex-col gap-1">
				<h3 className="font-semibold">{title}</h3>
				<p className="text-sm text-warm-600 dark:text-warm-300">{text}</p>
			</div>
			<div className="shrink-0">{action}</div>
		</li>
	)
}

// Before the first Operation: replaces the empty list. `createButton` is null for a
// Member who can't create one: they read the steps without the button.
export function TrialWelcome({ createButton }: { createButton: ReactNode }) {
	const { t } = useTranslation()
	const { data: session } = authClient.useSession()
	const firstName = session?.user.name.trim().split(/\s+/)[0]
	const k = 'organizationWorkspace.operationsPage.trial'
	const after = (step: number) => (
		<span className="text-sm font-medium text-warm-600 dark:text-warm-300">
			{t(`${k}.steps.after`, { step })}
		</span>
	)
	return (
		<div className="flex flex-col gap-6">
			<div className="flex flex-col gap-2">
				<PageTitle
					title={firstName ? t(`${k}.welcome`, { name: firstName }) : t(`${k}.welcomeNoName`)}
					label={t('organizationWorkspace.nav.operations')}
				/>
				<p className="text-warm-600 dark:text-warm-300">{t(`${k}.intro`)}</p>
			</div>
			<ol className="rounded-xl border bg-card">
				<Step
					number={1}
					title={t(`${k}.steps.create.title`)}
					text={t(`${k}.steps.create.text`)}
					action={createButton}
				/>
				<Step
					number={2}
					title={t(`${k}.steps.prepare.title`)}
					text={t(`${k}.steps.prepare.text`)}
					action={after(1)}
				/>
				<Step
					number={3}
					title={t(`${k}.steps.open.title`)}
					text={t(`${k}.steps.open.text`)}
					action={after(2)}
				/>
			</ol>
			<a href={TRIAL_DOCS_URL} target="_blank" rel="noreferrer" className={linkClass}>
				{t(`${k}.howItWorks`)}
			</a>
		</div>
	)
}

function NextCard({
	title,
	text,
	children,
}: {
	title: string
	text: string
	children: ReactNode
}) {
	return (
		<li className="flex flex-col gap-3 rounded-xl border bg-card p-5">
			<h4 className="font-semibold">{title}</h4>
			<p className="flex-1 text-sm text-warm-600 dark:text-warm-300">{text}</p>
			<div className="flex flex-col items-start gap-2">{children}</div>
		</li>
	)
}

// Once every Operation is closed: until when the data stays, and how to go on.
export function TrialNextSteps({ deletionAt }: { deletionAt: Date | string | null }) {
	const { t, i18n } = useTranslation()
	const k = 'organizationWorkspace.operationsPage.trial'
	// A link drawn as a button: `cn` resolves the border, and the global link colour is undone.
	const outline = cn(buttonVariants({ variant: 'outline' }), 'text-foreground no-underline')
	return (
		<div className="flex flex-col gap-6">
			{deletionAt && (
				<p className="text-sm text-warm-600 dark:text-warm-300">
					{t(`${k}.retention`, {
						date: new Date(deletionAt).toLocaleDateString(i18n.language, { dateStyle: 'long' }),
					})}
				</p>
			)}
			<section className="flex flex-col gap-4">
				<h3 className="text-xl font-semibold">{t(`${k}.next.title`)}</h3>
				<ul className="grid gap-4 md:grid-cols-[repeat(auto-fit,minmax(14rem,1fr))]">
					<NextCard title={t(`${k}.next.cloud.title`)} text={t(`${k}.next.cloud.text`)}>
						<a href={CONTACT_MAILTO} className={outline}>
							{t(`${k}.next.cloud.action`)}
						</a>
					</NextCard>
					{SELF_HOSTING_GUIDE_URL && (
						<NextCard title={t(`${k}.next.selfHosted.title`)} text={t(`${k}.next.selfHosted.text`)}>
							<a href={SELF_HOSTING_GUIDE_URL} target="_blank" rel="noreferrer" className={outline}>
								{t(`${k}.next.selfHosted.action`)}
							</a>
						</NextCard>
					)}
					<NextCard title={t(`${k}.next.feedback.title`)} text={t(`${k}.next.feedback.text`)}>
						<FeedbackButton size="default" />
						<a href={PARTNER_MAILTO} className={linkClass}>
							{t(`${k}.next.partner`)}
						</a>
					</NextCard>
				</ul>
			</section>
		</div>
	)
}
