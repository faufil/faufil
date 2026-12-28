import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

import { ParametresLink } from './parametres-link'
import type { PendingSetup } from './parametres-pending'
import type { ParametresSection } from './parametres-sections'

export const PENDING_SECTION: Record<PendingSetup, ParametresSection> = {
	moyens: 'moyens',
	participants: 'participants',
	zone: 'zone',
	sos: 'securite',
	responders: 'securite',
	admins: 'participants',
}

// « À régler »: one line per missing point, each with a way to the section that
// sets it. Nothing missing, no block.
export function PendingSetupCard({
	operationId,
	pending,
}: {
	operationId: string
	pending: PendingSetup[]
}) {
	const { t } = useTranslation()
	if (pending.length === 0) return null
	return (
		<Card className="gap-0 py-0" aria-labelledby="pending-setup-title">
			<div className="flex items-center justify-between border-b px-5 py-3.5">
				<h2 id="pending-setup-title" className="text-base font-semibold">
					{t('workspace.parametres.overview.pending.title')}
				</h2>
				<span className="text-sm text-muted-foreground">
					{t('workspace.parametres.overview.pending.count', { count: pending.length })}
				</span>
			</div>
			<ul className="divide-y">
				{pending.map((id) => (
					<li key={id} className="flex items-center gap-4 px-5 py-3">
						<div className="flex min-w-0 flex-1 flex-col">
							<span className="text-[15px] font-semibold">
								{t(`workspace.parametres.overview.pending.${id}.title`)}
							</span>
							<span className="text-sm text-muted-foreground">
								{t(`workspace.parametres.overview.pending.${id}.hint`)}
							</span>
						</div>
						<Button variant="outline" className="text-foreground" asChild>
							<ParametresLink operationId={operationId} section={PENDING_SECTION[id]}>
								{t(`workspace.parametres.overview.pending.${id}.action`)}
							</ParametresLink>
						</Button>
					</li>
				))}
			</ul>
		</Card>
	)
}
