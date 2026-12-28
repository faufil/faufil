import { Link } from '@tanstack/react-router'
import { ArrowRight, Copy } from 'lucide-react'
import type { ReactNode } from 'react'
import { Trans, useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { useOrganizationActivity } from '@/hooks/use-organization-counts'

import { OrganizationPageHead } from './organization-page-head'

// Head of the five Modèles pages (org-03, org-04): title, one line of
// subtitle, the create action, then the banner saying where these Templates go.
export function ModelsPageHead({
	organizationId,
	title,
	subtitle,
	action,
}: {
	organizationId: string
	title: string
	subtitle: string
	action?: ReactNode
}) {
	return (
		<div className="flex flex-col gap-4">
			<OrganizationPageHead title={title} subtitle={subtitle} action={action} />
			<ModelsBanner organizationId={organizationId} />
		</div>
	)
}

// A Template is copied at an Operation's creation only: changing it here
// never reaches an Operation already created. The link leads to those under way.
function ModelsBanner({ organizationId }: { organizationId: string }) {
	const { t } = useTranslation()
	const { activeCount } = useOrganizationActivity(organizationId)

	return (
		<div className="flex flex-wrap items-center gap-3 rounded-lg bg-blue-50 px-4 py-2.5 text-sm text-blue-800 dark:bg-blue-500/15 dark:text-blue-300">
			<Copy className="size-4 shrink-0" />
			<p className="min-w-0 flex-1">
				<Trans
					i18nKey="organizationWorkspace.modelsPage.banner"
					components={{ strong: <strong /> }}
				/>
			</p>
			{!!activeCount && (
				<Button variant="link" size="sm" className="text-inherit" asChild>
					<Link to="/organizations/$organizationId/operations" params={{ organizationId }}>
						{t('organizationWorkspace.modelsPage.activeOperations', { count: activeCount })}
						<ArrowRight />
					</Link>
				</Button>
			)}
		</div>
	)
}
