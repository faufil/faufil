import type { ComponentType } from 'react'

import { authClient } from '@/lib/auth-client'

import { WhatsNewProvider } from './whats-new-context'

// The "Nouveautés" card, dot and panel read the account's age from the session.
export function withWhatsNew(Layout: ComponentType) {
	return function WithWhatsNew() {
		const { data: session } = authClient.useSession()
		return (
			<WhatsNewProvider
				accountCreatedAt={session?.user ? new Date(session.user.createdAt) : undefined}
			>
				<Layout />
			</WhatsNewProvider>
		)
	}
}
