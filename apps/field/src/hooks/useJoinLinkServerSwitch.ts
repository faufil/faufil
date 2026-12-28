// "Continuer" on ServerSwitchScreen: the only place a join link's server address is
// ever called. In order: refuse while tracking or a Sortie en solo runs, check the address
// answers as a Faufil API, sign out of the current server through the normal path (the
// outbox is drained, nothing is left queued without warning), then switch profile with the
// join link carried through the remount, so the next screen is the join.

import { useState } from 'react'

import { fetchInstanceConfigAt } from '../lib/instance-config-fetch'
import { type JoinLinkServer, isFieldActivityInProgress } from '../lib/join-link-server'
import { type PendingJoinLink, persistPendingJoinLink } from '../lib/pending-join-link'
import { useServerProfile } from '../lib/server-profile'
import { useSignOut } from './useSignOut'

export type ServerSwitchFailure = 'tracking' | 'unreachable' | 'not-navis'

export interface ServerSwitchRequest {
	link: PendingJoinLink
	server: JoinLinkServer
}

export function useJoinLinkServerSwitch(request: ServerSwitchRequest, hasSession: boolean) {
	const { setProfile } = useServerProfile()
	const signOut = useSignOut()
	const [checking, setChecking] = useState(false)
	const [failure, setFailure] = useState<ServerSwitchFailure | null>(null)

	async function confirm() {
		if (checking) return
		setChecking(true)
		setFailure(null)
		try {
			if (await isFieldActivityInProgress()) {
				setFailure('tracking')
				return
			}
			const result = await fetchInstanceConfigAt(request.server.apiUrl)
			if (!result.ok) {
				setFailure(result.reason === 'not-navis' ? 'not-navis' : 'unreachable')
				return
			}
			if (hasSession) await signOut()
			// Signing out wipes local data, the pending link included: written back here.
			await persistPendingJoinLink(request.link)
			setProfile(request.server.profileId, request.server.address, result.config, {
				pendingJoinLink: request.link,
			})
		} catch {
			setFailure('unreachable')
		} finally {
			setChecking(false)
		}
	}

	return { checking, failure, confirm }
}
