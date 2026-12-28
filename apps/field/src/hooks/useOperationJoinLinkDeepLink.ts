// Deep link opened from an Operation Join Link's QR code/poster:
// `faufil://join?id=...` (custom scheme, scanned or tapped inside
// App Terrain) or `https://${UNIVERSAL_LINK_DOMAIN}/join?id=...` (Universal
// Link/App Link, same domain as the magic-link flow). Same shape as
// useResetPasswordDeepLink.ts: unlike useMagicLinkDeepLink.ts, this doesn't
// call the API itself — it only extracts the join link's id and hands it to
// RootNavigator (App.tsx), which swaps in JoinOperationScreen. That screen
// calls operationJoinLink.get/join once mounted, gated behind its own explicit
// "Rejoindre" confirm gesture (opening the link is never itself
// sufficient consent).
//
// A link made on another server carries its address (parseOperationJoinLink).
// When it isn't the active server, `serverSwitch` is set instead of `joinLinkId`, and
// RootNavigator shows ServerSwitchScreen: nothing is asked of that server before the
// person confirms. An address this phone must not follow is a malformed link.

import { parseOperationJoinLink } from '@faufil/domain'
import { useEffect, useRef, useState } from 'react'
import { Linking } from 'react-native'

import type { EntryError } from '../lib/entry-error'
import { isActiveServer, resolveJoinLinkServer } from '../lib/join-link-server'
import { type PendingJoinLink, persistPendingJoinLink } from '../lib/pending-join-link'
import { useServerProfile } from '../lib/server-profile'
import type { ServerSwitchRequest } from './useJoinLinkServerSwitch'

export interface OperationJoinLinkDeepLinkState {
	// Set only when the link belongs to the active server (or names none).
	joinLinkId: string | null
	// Set when the link names another server: confirm before switching.
	serverSwitch: ServerSwitchRequest | null
	// Set when an opened URL matches this flow's scheme/host but its `id`
	// doesn't decode to a usable value, or its server address is refused. Distinct
	// from `joinLinkId` staying null for a URL of a different flow, which is not an error.
	linkError: EntryError | null
	// Called by RootNavigator once the join is done — joined, or the user explicitly
	// gave up. Clears the persisted intent too, so a consumed or abandoned link
	// never resurfaces at the next launch.
	clear: () => void
}

export function useOperationJoinLinkDeepLink(
	// Read from storage in the startup barrier (App.tsx) before the first
	// render, so a restart between the join link and the sign-in link that follows it
	// no longer drops the intent, and the navigator never flashes the wrong screen.
	initialJoinLink: PendingJoinLink | null,
): OperationJoinLinkDeepLinkState {
	const activeApiUrl = useServerProfile().profile.apiUrl
	const [pending, setPending] = useState<PendingJoinLink | null>(initialJoinLink)
	const [linkError, setLinkError] = useState<EntryError | null>(null)
	// Same single-use guard as useResetPasswordDeepLink/useMagicLinkDeepLink —
	// `getInitialURL` and the first `url` event can both fire for the same
	// cold-start link.
	const handledIdsRef = useRef(new Set<string>())
	// Same dedupe as useMagicLinkDeepLink.ts's handledMalformedUrlsRef,
	// keyed by the raw URL rather than an id (a malformed URL never produces
	// one): without it, getInitialURL and the url event firing for the same
	// cold-start link each call setLinkError with a distinct object reference,
	// which RootNavigator's effect (keyed on linkError by reference) reacts to
	// twice - the native Alert for a malformed link shows stacked, doubled.
	const handledMalformedUrlsRef = useRef(new Set<string>())

	useEffect(() => {
		function handle(url: string) {
			const parsed = parseOperationJoinLink(url)
			if (!parsed) return
			if (
				parsed.status === 'malformed' ||
				(parsed.serverUrl !== null && !resolveJoinLinkServer(parsed.serverUrl))
			) {
				if (handledMalformedUrlsRef.current.has(url)) return
				handledMalformedUrlsRef.current.add(url)
				setLinkError({ family: 'malformed-link' })
				return
			}
			if (handledIdsRef.current.has(parsed.joinLinkId)) return
			handledIdsRef.current.add(parsed.joinLinkId)
			const link = { joinLinkId: parsed.joinLinkId, serverUrl: parsed.serverUrl }
			setPending(link)
			void persistPendingJoinLink(link)
		}

		Linking.getInitialURL().then((url) => {
			if (url) handle(url)
		})
		const subscription = Linking.addEventListener('url', ({ url }) => handle(url))
		return () => subscription.remove()
	}, [])

	const server = pending?.serverUrl ? resolveJoinLinkServer(pending.serverUrl) : null
	const needsSwitch = server !== null && !isActiveServer(server, activeApiUrl)
	return {
		joinLinkId: pending && !needsSwitch ? pending.joinLinkId : null,
		serverSwitch: pending && server && needsSwitch ? { link: pending, server } : null,
		linkError,
		clear: () => {
			setPending(null)
			setLinkError(null)
			handledIdsRef.current.clear() // a cancelled QR code can be scanned again
			void persistPendingJoinLink(null)
		},
	}
}
