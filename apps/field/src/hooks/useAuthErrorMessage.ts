import { type AuthRefusal, authErrorKey } from '@faufil/domain'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { useServerProfile } from '../lib/server-profile'

// A Better Auth refusal in the language of the app, never its raw English
// `error.message`. A server that never answered keeps its own message naming the address
// tried.
export function useAuthErrorMessage() {
	const { t } = useTranslation()
	const { profile } = useServerProfile()
	return useCallback(
		(error: AuthRefusal, fallback: string) =>
			t(authErrorKey(error, { fallback, unreachable: 'auth.serverUnreachable' }), {
				server: profile.apiUrl,
			}),
		[t, profile.apiUrl],
	)
}
