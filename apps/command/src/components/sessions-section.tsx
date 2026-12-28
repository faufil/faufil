import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AccountSection } from '@/components/account-section'
import { RevokeOtherSessions } from '@/components/revoke-other-sessions'
import { RevokeSessionDialog } from '@/components/revoke-session-dialog'
import { SessionList } from '@/components/session-list'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

type SessionRow = RouterOutputs['session']['listMine'][number]

// "mes appareils": every session the caller can present a token
// for, with a revoke action per row. Self-scoped end to end (`session.listMine`/
// `revokeMine` only ever touch the caller's own rows) — no confirmation-armed
// typing like `DeleteAccountSection`, since revoking one session is reversible
// (log back in) where deleting the account is not. Plus « Déconnecter les autres ».
export function SessionsSection({ id }: { id: string }) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const { data: sessions } = useQuery(trpc.session.listMine.queryOptions())
	const [revokingSession, setRevokingSession] = useState<SessionRow | null>(null)
	const refresh = () =>
		queryClient.invalidateQueries({ queryKey: trpc.session.listMine.queryKey() })
	const revoke = useMutation(
		trpc.session.revokeMine.mutationOptions({
			onSuccess: () => {
				refresh()
				setRevokingSession(null)
			},
		}),
	)
	const hasOthers = (sessions ?? []).some((session) => !session.isCurrent)
	return (
		<AccountSection
			id={id}
			title={t('sessions.title')}
			action={hasOthers && <RevokeOtherSessions onDone={refresh} />}
		>
			<SessionList
				sessions={sessions ?? []}
				onRevoke={setRevokingSession}
				isRevoking={revoke.isPending}
			/>
			<RevokeSessionDialog
				open={!!revokingSession}
				onOpenChange={(open) => !open && setRevokingSession(null)}
				isPending={revoke.isPending}
				onConfirm={() => {
					if (revokingSession) revoke.mutate({ sessionId: revokingSession.id })
				}}
			/>
		</AccountSection>
	)
}
