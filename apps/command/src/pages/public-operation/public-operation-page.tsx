// The public entry point for a demo Operation:
// `…/p/$operationId#<secret>`. Outside appLayoutRoute (router.tsx), like
// loginRoute/orgInviteRoute — the visitor starts with no session at all.
// On mount: read the secret from the URL *fragment* (never sent to any
// server, never in a Referer), exchange it for a normal
// Better Auth session via the pre-auth Hono route, then scrub the
// fragment from the address bar before the workspace ever renders. A missing
// fragment (a reload after the first exchange already stripped it) falls
// back to "is there already a session?" rather than failing outright — the
// cookie, not the fragment, is what actually carries the visit forward.
import { getRouteApi } from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { authClient } from '@/lib/auth-client'
import { publicLinkErrorScreenText } from '@/lib/public-link-error-screen-text'
import { type PublicLinkExchangeErrorCode, exchangePublicLink } from '@/lib/public-link-exchange'

import { PublicOperationErrorScreen, PublicOperationScreen } from './public-operation-screen'
import { PublicOperationWorkspace } from './public-operation-workspace'

const routeApi = getRouteApi('/p/$operationId')

type ExchangeStatus =
	| { kind: 'exchanging' }
	| { kind: 'ready' }
	| { kind: 'error'; code: PublicLinkExchangeErrorCode }

export function PublicOperationPage() {
	const { t } = useTranslation()
	const { operationId } = routeApi.useParams()
	const { refetch: refetchSession } = authClient.useSession()
	const [status, setStatus] = useState<ExchangeStatus>({ kind: 'exchanging' })

	const mountedRef = useRef(true)
	useEffect(
		() => () => {
			mountedRef.current = false
		},
		[],
	)

	// Split out (not inlined in the effect below) so the NETWORK_ERROR
	// screen's "Réessayer" can call it directly, not just once on mount.
	// `getSession()` can reject (network failure), not just resolve with no
	// session: left unhandled, that used to leave `status` stuck at
	// `exchanging` forever (a `void run()` rejection has nowhere to go) — the
	// infinite-loading screen from the App PC audit. A rejection is treated the
	// same as "no session": an explicit error screen, never a perpetual spinner.
	const checkExistingSession = useCallback(async () => {
		try {
			const { data } = await authClient.getSession()
			if (!mountedRef.current) return
			setStatus(data ? { kind: 'ready' } : { kind: 'error', code: 'INVALID_LINK' })
		} catch {
			if (!mountedRef.current) return
			setStatus({ kind: 'error', code: 'NETWORK_ERROR' })
		}
	}, [])

	// biome-ignore lint/correctness/useExhaustiveDependencies: runs once per mount, keyed on operationId only — refetchSession/checkExistingSession are stable enough for this one-shot exchange
	useEffect(() => {
		let cancelled = false
		// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: the link exchange reads as one sequence: exchange, scrub the fragment, refresh the session
		async function run() {
			const secret = window.location.hash.slice(1)

			if (secret) {
				const result = await exchangePublicLink(operationId, secret)
				// Scrub the fragment before anything else renders, success or not —
				// it must never linger in the address bar.
				// Except when signed in as a non-member: the address is what
				// they copy into a private window.
				const keepSecret = result.status === 'error' && result.code === 'SIGNED_IN'
				if (!keepSecret) window.history.replaceState(null, '', window.location.pathname)
				if (cancelled) return
				if (result.status === 'error') {
					setStatus({ kind: 'error', code: result.code })
					return
				}
				await refetchSession()
				if (cancelled) return
				setStatus({ kind: 'ready' })
				return
			}

			// No fragment — either a reload after the first exchange already
			// stripped it (a live cookie session should still be there), or a
			// stale/bare bookmark with nothing to authenticate.
			await checkExistingSession()
		}

		void run()
		return () => {
			cancelled = true
		}
	}, [operationId])

	if (status.kind === 'exchanging') {
		return (
			<PublicOperationScreen>
				<p className="text-muted-foreground text-sm">{t('publicOperation.loading')}</p>
			</PublicOperationScreen>
		)
	}

	if (status.kind === 'error') {
		const keys = publicLinkErrorScreenText(status.code)
		return (
			<PublicOperationErrorScreen
				titleKey={keys.title}
				bodyKey={keys.body}
				onRetry={status.code === 'NETWORK_ERROR' ? () => void checkExistingSession() : undefined}
			/>
		)
	}

	return <PublicOperationWorkspace operationId={operationId} />
}
