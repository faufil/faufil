import { useQuery } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AuthLayout } from '@/components/auth-layout'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { PERMISSION_LABEL_KEYS } from '@/lib/application-permission-labels'
import { authClient } from '@/lib/auth-client'
import {
	type OAuthRequest,
	isOAuthRequestExpired,
	leavePage,
	pageOAuthRequest,
} from '@/lib/oauth-request'
import { useTheme } from '@/lib/use-theme'

// Where the authorization server sends a signed-in person so they accept
// or refuse an Application. The server sends them to /login first when they have no
// session; the sign-in then leads back here.
//
// The Application's name is the client's own text: always rendered as a React text node,
// never as HTML. nginx.conf forbids framing this page (`frame-ancestors 'none'`), so no
// other site can lay its own buttons over « Autoriser ».

// The module serves an Application's public fields to a signed-in person only.
function useApplicationName(clientId: string | undefined, signedIn: boolean) {
	return useQuery({
		queryKey: ['oauth-public-client', clientId],
		enabled: !!clientId && signedIn,
		retry: false,
		queryFn: async () => {
			const { data, error } = await authClient.$fetch<{ client_name?: string }>(
				'/oauth2/public-client',
				{ method: 'GET', query: { client_id: clientId ?? '' } },
			)
			if (error) throw new Error(error.message ?? 'unknown application')
			return data?.client_name || clientId || ''
		},
	})
}

// The page again, from a fresh sign-in: the signed request comes back here afterwards.
function loginAddress(request: OAuthRequest): string {
	return `/login?${request.query}`
}

function ConsentChoice({
	request,
	name,
	email,
}: { request: OAuthRequest; name: string; email: string }) {
	const { t } = useTranslation()
	const [pending, setPending] = useState<'accept' | 'refuse' | null>(null)
	const [failed, setFailed] = useState(false)

	async function answer(accept: boolean) {
		setPending(accept ? 'accept' : 'refuse')
		setFailed(false)
		// On success the auth client follows the returned address, back to the Application.
		const { data, error } = await authClient.$fetch<{ redirect?: boolean }>('/oauth2/consent', {
			method: 'POST',
			body: { accept, oauth_query: request.query },
		})
		if (error || data?.redirect !== true) {
			setFailed(true)
			setPending(null)
		}
	}

	async function switchAccount() {
		await authClient.signOut()
		leavePage(loginAddress(request))
	}

	return (
		<div className="flex flex-col gap-4">
			<p className="text-center text-sm text-muted-foreground">
				{t('oauthConsent.subtitle', { name, email })}
			</p>
			<ul className="flex flex-col gap-2 rounded-lg border p-3 text-sm">
				{request.permissions.map((permission) => (
					<li key={permission} className="flex items-center gap-2">
						<Check aria-hidden className="size-4 shrink-0 text-primary" />
						{t(PERMISSION_LABEL_KEYS[permission])}
					</li>
				))}
			</ul>
			<p className="text-sm text-muted-foreground">{t('oauthConsent.revokeHint')}</p>
			{failed && <Alert variant="destructive">{t('oauthConsent.failed')}</Alert>}
			<div className="flex flex-col gap-2">
				<Button className="min-h-11" disabled={!!pending} onClick={() => answer(true)}>
					{t('oauthConsent.accept')}
				</Button>
				<Button
					variant="outline"
					className="min-h-11"
					disabled={!!pending}
					onClick={() => answer(false)}
				>
					{t('oauthConsent.refuse')}
				</Button>
				<Button variant="link" className="min-h-11" disabled={!!pending} onClick={switchAccount}>
					{t('oauthConsent.switchAccount')}
				</Button>
			</div>
		</div>
	)
}

export function OAuthConsentPage() {
	const { t } = useTranslation()
	// The person is signed in: the page takes the theme they chose in the app.
	useTheme()
	const [request] = useState(() => pageOAuthRequest())
	const { data: session, isPending: sessionPending } = authClient.useSession()
	const { data: name, isError } = useApplicationName(request?.clientId, !!session)

	const signedOut = !!request && !sessionPending && !session
	useEffect(() => {
		if (signedOut && request) leavePage(loginAddress(request))
	}, [signedOut, request])

	if (signedOut || sessionPending) return null
	if (!request || isError) {
		return (
			<AuthLayout title={t('oauthConsent.invalidTitle')}>
				<Alert variant="destructive">{t('oauthConsent.invalid')}</Alert>
			</AuthLayout>
		)
	}
	if (!session || name === undefined) return null

	if (isOAuthRequestExpired(request)) {
		return (
			<AuthLayout title={t('oauthConsent.title', { name })}>
				<Alert variant="warning">{t('oauthConsent.expired', { name })}</Alert>
			</AuthLayout>
		)
	}
	if (request.unknownScopes.length > 0) {
		return (
			<AuthLayout title={t('oauthConsent.title', { name })}>
				<Alert variant="destructive">
					{t('oauthConsent.unknownPermission', { scopes: request.unknownScopes.join(', ') })}
				</Alert>
			</AuthLayout>
		)
	}

	return (
		<AuthLayout title={t('oauthConsent.title', { name })}>
			<ConsentChoice request={request} name={name} email={session.user.email} />
		</AuthLayout>
	)
}
