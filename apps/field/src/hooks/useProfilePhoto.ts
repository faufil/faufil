// Wires profile-photo.ts to this app: the server this session talks to, its
// token, the network state and Better Auth's own session store.
import { useMemo } from 'react'

import { getAuthToken, useAuthClient } from '../lib/auth-client'
import { readConnectivity } from '../lib/connectivity'
import { createTimeoutFetch } from '../lib/fetch-timeout'
import {
	PhotoNetworkError,
	PhotoRefusedError,
	type ProfilePhotoDeps,
	uploadProfilePhoto,
} from '../lib/profile-photo'
import { useServerProfile } from '../lib/server-profile'

// Longer than the 15 s of other requests: a 1024 px photo on a weak signal takes a while.
const UPLOAD_TIMEOUT_MS = 60_000

export function useProfilePhoto(): ProfilePhotoDeps {
	const authClient = useAuthClient()
	// `refetch` publishes the new session to every `useSession()` reader, which a bare
	// `getSession()` does not (auth-client.ts).
	const { refetch } = authClient.useSession()
	const { profile } = useServerProfile()

	return useMemo<ProfilePhotoDeps>(
		() => ({
			isOnline: async () => (await readConnectivity()).online,
			upload: (file) =>
				uploadProfilePhoto(
					createTimeoutFetch(fetch, UPLOAD_TIMEOUT_MS),
					{ apiUrl: profile.apiUrl, requestOrigin: profile.requestOrigin, token: getAuthToken() },
					file,
				),
			setImage: async (image) => {
				const { error } = await authClient.updateUser({ image }).catch((cause: unknown) => {
					throw new PhotoNetworkError(cause)
				})
				// Status 0: the request never got an answer, so it is the network's.
				if (error?.status) throw new PhotoRefusedError(error.status)
				if (error) throw new PhotoNetworkError(error.message)
			},
			refreshSession: () => refetch(),
		}),
		[authClient, refetch, profile],
	)
}
