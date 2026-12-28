import { createI18nInstance } from '@faufil/i18n'
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { I18nextProvider } from 'react-i18next'
import { Toaster, toast } from 'sonner'
import './fonts'
import './index.css'
import { startAudienceTracking } from './lib/audience-tracking'
import { authClient } from './lib/auth-client'
import { mutationErrorMessage } from './lib/mutation-error-message'
import {
	getTrpcErrorCode,
	resolveErrorToastKey,
	shouldSuppressErrorToast,
} from './lib/query-error-handling'
import { shouldRetryQuery } from './lib/query-retry'
import { resolveAppLanguage } from './lib/resolve-app-language'
import { createLoginRedirect } from './lib/return-to'
import { TRPCProvider, trpcClient } from './lib/trpc'
import { applyStoredTheme } from './lib/use-theme'
import { installZodErrorMap } from './lib/zod-error-map'
import { router } from './router'

const i18n = createI18nInstance(resolveAppLanguage())
installZodErrorMap((key, options) => i18n.t(key, options))

// A session that expired mid-route never redirected until the next
// navigation re-ran `beforeLoad`: panels just went quietly empty instead.
// `returnTo` is the path of the page, not its full address.
const redirectToLogin = createLoginRedirect({
	signOut: () => authClient.signOut(),
	navigate: (options) => router.navigate(options),
	location: () => window.location,
})

// Global fallback so a mutation failing server-side always surfaces something
// on screen, even for call sites that don't set their own onError.
const queryClient = new QueryClient({
	defaultOptions: { queries: { retry: shouldRetryQuery } },
	mutationCache: new MutationCache({
		onError: (error, _variables, _context, mutation) => {
			if (shouldSuppressErrorToast(mutation.meta)) return
			toast.error(mutationErrorMessage(error, i18n.t))
		},
	}),
	// The query-side equivalent: 120 `useQuery` call sites, almost none
	// of which distinguish a failed request from "no data yet". This surfaces
	// every one of them, deduped per queryKey (via sonner's `id`) so a session
	// loss that fails a dozen queries at once shows one toast, not a dozen. A
	// query that shows its own error screen opts out with `meta.suppressErrorToast`.
	queryCache: new QueryCache({
		onError: (error, query) => {
			const code = getTrpcErrorCode(error)
			if (code === 'UNAUTHORIZED') {
				void redirectToLogin()
				return
			}
			if (shouldSuppressErrorToast(query.meta)) return
			toast.error(i18n.t(resolveErrorToastKey(code, 'common.queryError')), {
				id: JSON.stringify(query.queryKey),
			})
		},
	}),
})

startAudienceTracking(router, queryClient)

applyStoredTheme()
const rootElement = document.getElementById('root')
if (!rootElement) {
	throw new Error('#root element not found in index.html')
}

createRoot(rootElement).render(
	<StrictMode>
		<I18nextProvider i18n={i18n}>
			<QueryClientProvider client={queryClient}>
				<TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
					<RouterProvider router={router} />
					<Toaster richColors position="bottom-right" />
				</TRPCProvider>
			</QueryClientProvider>
		</I18nextProvider>
	</StrictMode>,
)
