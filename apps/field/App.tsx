import { createI18nInstance } from '@faufil/i18n'
import type { i18n as I18nInstance } from 'i18next'
import { useEffect, useRef, useState } from 'react'

import { SplashScreen } from './src/components/SplashScreen'
import { persistActiveAssignment } from './src/lib/active-assignment'
import { clearFieldSessionCache } from './src/lib/auth-client'
import { installConsoleLogging, installGlobalErrorLogging } from './src/lib/diagnostic-log'
import { runFieldBootstrap } from './src/lib/field-bootstrap'
import { setFieldDebugLoggingEnabled } from './src/lib/field-debug'
import { persistKnownSosOperation } from './src/lib/known-sos'
import type { PendingJoinLink } from './src/lib/pending-join-link'
import { clearPersistedQueryCache } from './src/lib/query-persistence'
import {
	type ServerProfile,
	type ServerProfileContextValue,
	persistSelection,
	resolveProfile,
} from './src/lib/server-profile'
import { DEFAULT_THEME_PREFERENCE } from './src/lib/theme-preference'
import { AuthedProviders } from './src/providers/AuthedProviders'
import { RootProviders } from './src/providers/RootProviders'
import type { LoginCredentialsDraft } from './src/screens/LoginScreen'
import { applyThemePreference } from './src/theme/AppearanceProvider'

// The navigation shell lives in its own tested file; re-exported for
// App.test.tsx's `import { RootNavigator } from './App'`.
export { RootNavigator } from './src/navigation/RootNavigator'

// Installed at module load, so an error during startup is captured too.
installGlobalErrorLogging()
installConsoleLogging()

export default function App() {
	// The Bearer token cache (src/lib/auth-client.ts) is primed from the Keychain here,
	// before anything renders that could make an authenticated call.
	const [tokenLoaded, setTokenLoaded] = useState(false)
	const [profile, setProfileState] = useState<ServerProfile | null>(null)
	const [offgridAddress, setOffgridAddress] = useState('')
	// The Local profile's API URL override (empty = built-in default).
	const [localAddress, setLocalAddress] = useState('')
	// The "Mon serveur" selection, announced config included.
	const [custom, setCustom] = useState({ address: '', webOrigin: '', mapStyleUrl: '' })
	// Hydrated below (or carried by a server switch): the deep-link hook's start.
	const [pendingJoinLink, setPendingJoinLink] = useState<PendingJoinLink | null>(null)
	// Amendment — the Operation this device is already tracking, read
	// once here so RootNavigator's first render already knows it — deciding only after
	// OperationPicker mounts is what produced the flash this ticket removes.
	const [activeOperationId, setActiveOperationId] = useState<string | null>(null)
	// LoginScreen's draft, owned here (never remounted) so a profile switch keeps it.
	const loginDraftRef = useRef<LoginCredentialsDraft>({ email: '', password: '' })
	// Bumped on every profile switch so `AuthedProviders` below always remounts, even
	// if a re-typed off-grid address happens to normalize to the same apiUrl as before.
	const [profileVersion, setProfileVersion] = useState(0)
	// Created once the stored language is read (`createI18nInstance` needs it at
	// construction time), so `null` gates rendering below until then.
	const [i18n, setI18n] = useState<I18nInstance | null>(null)
	const [themePreference, setThemePreference] = useState(DEFAULT_THEME_PREFERENCE)

	useEffect(() => {
		// Must resolve before MainTabs/usePositionTracking can mount: the native
		// SDK's log verbosity is only read once per app lifecycle, at the first
		// `ready()` call, so the flag has to be set before tracking ever starts.
		// `runFieldBootstrap` bounds every read and never rejects, so a single stuck
		// read can no longer strand the whole app on the splash screen forever.
		void runFieldBootstrap().then(
			({ selection, language, themePreference, fieldDebugLogging, ...rest }) => {
				// Before the first screen renders, so nothing flashes light.
				applyThemePreference(themePreference)
				setThemePreference(themePreference)
				setFieldDebugLoggingEnabled(fieldDebugLogging)
				setOffgridAddress(selection.offgridAddress)
				setLocalAddress(selection.localAddress)
				setCustom({
					address: selection.customAddress,
					webOrigin: selection.customWebOrigin,
					mapStyleUrl: selection.customMapStyleUrl,
				})
				setProfileState(resolveProfile(selection))
				setI18n(createI18nInstance(language))
				setPendingJoinLink(rest.pendingJoinLink)
				setActiveOperationId(rest.activeOperationId)
				setTokenLoaded(true)
			},
		)
	}, [])

	const setProfile: ServerProfileContextValue['setProfile'] = (id, address, instance, carry) => {
		// Only a join link's server switch carries one: no used link comes back.
		setPendingJoinLink(carry?.pendingJoinLink ?? null)
		const nextAddress = id === 'offgrid' ? (address ?? offgridAddress) : offgridAddress
		// `local` carries its own address slot, so switching Local/Hors-ligne
		// doesn't overwrite the other one's.
		const nextLocalAddress = id === 'local' ? (address ?? localAddress) : localAddress
		const nextCustom =
			id === 'custom' && address && instance
				? { address, webOrigin: instance.webOrigin, mapStyleUrl: instance.mapStyleUrl ?? '' }
				: custom
		const selection = {
			profileId: id,
			offgridAddress: nextAddress,
			localAddress: nextLocalAddress,
			customAddress: nextCustom.address,
			customWebOrigin: nextCustom.webOrigin,
			customMapStyleUrl: nextCustom.mapStyleUrl,
		}
		setCustom(nextCustom)
		setOffgridAddress(nextAddress)
		setLocalAddress(nextLocalAddress)
		setProfileState(resolveProfile(selection))
		setProfileVersion((v) => v + 1)
		void persistSelection(selection)
		// Clears the cached token *and* session: a production session must
		// never survive onto the Hors-ligne/Local stack (auth-client.ts's module-level cache is
		// shared across profiles, `AuthedProviders`'s remount only rebuilds its own clients).
		void clearFieldSessionCache()
		// Same for the persisted query cache, keyed globally: the next profile's
		// fresh QueryClient would otherwise restore *this* profile's Operation data.
		void clearPersistedQueryCache()
		// The persisted Assignment and SOS, keyed globally too.
		void persistActiveAssignment(null)
		void persistKnownSosOperation(null)
	}

	if (!tokenLoaded || !profile || !i18n) {
		return <SplashScreen />
	}

	return (
		<RootProviders
			i18n={i18n}
			profile={profile}
			offgridAddress={offgridAddress}
			localAddress={localAddress}
			customAddress={custom.address}
			setProfile={setProfile}
			themePreference={themePreference}
		>
			<AuthedProviders
				key={profileVersion}
				profile={profile}
				initialJoinLink={pendingJoinLink}
				initialActiveOperationId={activeOperationId}
				loginDraftRef={loginDraftRef}
			/>
		</RootProviders>
	)
}
