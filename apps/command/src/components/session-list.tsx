import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { sessionActivity, sessionDeviceName } from '@/lib/session-device'
import type { RouterOutputs } from '@/lib/trpc'

type SessionRow = RouterOutputs['session']['listMine'][number]

// Shared between "mes appareils" (profile-page.tsx) and an Organization Admin's
// view of a member's sessions (organization-workspace/member-dialogs.tsx)
// — same row shape (`sessionSchema`, @faufil/domain), same list, only the data
// source and the door (`requireOrgRole` vs the caller's own id) differ. A device
// reads « Chrome sur Linux », and the one in use has no button.
export function SessionList({
	sessions,
	onRevoke,
	isRevoking,
}: {
	sessions: SessionRow[]
	onRevoke: (session: SessionRow) => void
	isRevoking: boolean
}) {
	const { t, i18n } = useTranslation()

	if (sessions.length === 0) {
		return <p className="text-sm text-muted-foreground">{t('sessions.empty')}</p>
	}

	return (
		<ul className="flex flex-col divide-y rounded-lg border bg-card">
			{sessions.map((session) => (
				<li key={session.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
					<div className="min-w-0">
						<div className="truncate text-[15px] font-semibold">
							{sessionDeviceName(session.userAgent, t)}
						</div>
						<div className="truncate text-sm text-muted-foreground">
							{sessionActivity(session, new Date(), i18n.language, t)}
						</div>
					</div>
					{session.isCurrent ? (
						<Badge className="bg-primary/12 text-primary">{t('sessions.currentDevice')}</Badge>
					) : (
						<Button
							variant="outline"
							size="sm"
							disabled={isRevoking}
							onClick={() => onRevoke(session)}
						>
							{t('sessions.revokeAction')}
						</Button>
					)}
				</li>
			))}
		</ul>
	)
}
