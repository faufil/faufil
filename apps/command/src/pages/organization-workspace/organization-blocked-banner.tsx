import { Ban } from 'lucide-react'
import { Trans } from 'react-i18next'

import { Alert } from '@/components/ui/alert'

const SUPPORT_EMAIL = 'hello@faufil.org'

// An Instance Manager blocked this Organization after an abuse report. Its members
// still read everything; the reason is never sent to them.
export function OrganizationBlockedBanner({ blockedAt }: { blockedAt?: Date | string | null }) {
	if (!blockedAt) return null
	return (
		<Alert variant="destructive" className="flex items-center gap-2">
			<Ban className="size-4 shrink-0" aria-hidden />
			<span>
				<Trans
					i18nKey="organizationWorkspace.blocked"
					values={{ email: SUPPORT_EMAIL }}
					components={{
						mail: (
							<a className="font-medium underline" href={`mailto:${SUPPORT_EMAIL}`}>
								{SUPPORT_EMAIL}
							</a>
						),
					}}
				/>
			</span>
		</Alert>
	)
}
