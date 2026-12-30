import AsyncStorage from '@react-native-async-storage/async-storage'
import { createContext, useContext } from 'react'
import { Platform } from 'react-native'

import { DEFAULT_STREETS_STYLE_URL } from './map-styles'
import type { PendingJoinLink } from './pending-join-link'
import { enforceOffgridScheme, isRefusedPlainHttp } from './server-address-policy'
import { type InstanceConfig, buildCustomProfile } from './server-profile-custom'

// Runtime-selectable replacement for the old build-time `TARGET` constant: a
// field crew switches backend from the login screen, with no rebuild.

export type ServerProfileId = 'local' | 'production' | 'offgrid' | 'custom'

export interface ServerProfile {
	id: ServerProfileId
	label: string
	apiUrl: string
	// Better Auth's `trustedOrigins` check (packages/db/src/auth.ts) rejects
	// any request with no matching `Origin` header, mobile fetch calls
	// included — this is the stand-in value each profile sends, matching
	// whatever `FAUFIL_WEB_ORIGIN` that deployment's server was configured
	// with (same rationale as the old config.ts's `REQUEST_ORIGIN`).
	requestOrigin: string
	// The "Plan" basemap style URL (map-styles.ts's `buildMapStyles`).
	// Every built-in profile uses the same public URL today; carrying it on the profile
	// lets a future off-grid box serve its own without changing map-styles.ts.
	mapStyleUrl: string
}

const DEFAULT_API_PORT = '3002'
// Was "Hors-ligne", which reads as a network state: this is a self-hosted box
// brought on site. Not localized, like the "Local"/"Production" labels.
export const OFFGRID_LABEL = 'Boîtier local'

const LOCAL_REQUEST_ORIGIN = 'http://localhost:5173'

// The Android emulator can't reach the host's `localhost` directly (`10.0.2.2`
// is its documented alias for the host loopback) — the iOS Simulator shares
// the host's network stack, so plain `localhost` works there.
export const DEFAULT_LOCAL_API_URL =
	Platform.select({ android: 'http://10.0.2.2:3002', default: 'http://localhost:3002' }) ??
	'http://localhost:3002'

// The Local profile used to hard-code the URL above, scheme included. Since
// the local API can be served over HTTPS (an opt-in mkcert setup), that made
// the profile unusable for anyone who turned it on: the other end of the wire became
// variable while this end stayed frozen, with no setting to follow it. The address is
// now overridable at runtime, exactly like the off-grid one — which is also what was
// decided when we replaced the build-time `TARGET` constant, so nobody has to edit
// source and rebuild to change server. An empty override keeps today's behaviour
// verbatim, so a dev on plain HTTP configures nothing.
export function buildLocalProfile(address?: string): ServerProfile {
	const trimmed = address?.trim() ?? ''
	return {
		id: 'local',
		label: 'Local',
		apiUrl: trimmed ? normalizeServerAddress(trimmed) : DEFAULT_LOCAL_API_URL,
		requestOrigin: LOCAL_REQUEST_ORIGIN,
		mapStyleUrl: DEFAULT_STREETS_STYLE_URL,
	}
}

export const LOCAL_PROFILE: ServerProfile = buildLocalProfile()

export const PRODUCTION_PROFILE: ServerProfile = {
	id: 'production',
	label: 'Production',
	apiUrl: 'https://api.faufil.app',
	requestOrigin: 'https://faufil.app',
	mapStyleUrl: DEFAULT_STREETS_STYLE_URL,
}

// Local is never reachable from a real device (10.0.2.2/localhost mean the host
// machine): hidden outside debug builds.
export function selectableProfiles(): ServerProfile[] {
	return __DEV__ ? [LOCAL_PROFILE, PRODUCTION_PROFILE] : [PRODUCTION_PROFILE]
}

// The pill/picker are noise, not a choice, once there's only one real
// destination and the crew is already on it: a tester with nothing but Production to
// pick from learns nothing from a permanently-visible server pill (Story 1/2). Visible
// when there's an actual choice to make (`selectableProfiles().length > 1` — always
// true in a dev build, see `selectableProfiles()` above) **or** when the active
// profile has drifted from the build's own default — a device already configured on
// an off-grid box must always show where it's pointed, even in a release build with
// no other choice on offer (Story 7); this is the branch that keeps the pill from
// disappearing the moment it would actually matter.
export function shouldShowServerPicker(profileId: ServerProfileId): boolean {
	return selectableProfiles().length > 1 || profileId !== defaultSelection().profileId
}

// A self-hosted box brought on site for an off-the-grid operation — its
// address changes with every deployment (DHCP, different hardware each
// time), so unlike Local/Production this one is entered by the user rather
// than fixed in code. Reuses Local's `requestOrigin`: it's the same
// self-hosted Docker Compose stack (see apps/field/README.md), which keeps
// `FAUFIL_WEB_ORIGIN`'s default unless someone explicitly reconfigures it —
// not worth a second field for a value a field crew has no context to fill in.
export function buildOffgridProfile(address: string): ServerProfile {
	const apiUrl = enforceOffgridScheme(normalizeServerAddress(address))
	return {
		id: 'offgrid',
		label: OFFGRID_LABEL,
		apiUrl,
		requestOrigin: LOCAL_REQUEST_ORIGIN,
		// An off-grid box has no internet once on site, so the
		// public DEFAULT_STREETS_STYLE_URL every other profile falls back to would
		// never load there. `docker-compose.yml`'s `tileserver` service serves the
		// box's own tiles on the same host as the API, fixed port 8084 (see
		// docs/deploy/off-grid-box-prep.md §5) — derived here rather than typed by
		// the field crew a second time.
		mapStyleUrl: deriveOffgridMapStyleUrl(apiUrl),
	}
}

const OFFGRID_TILESERVER_PORT = '8084'

// Swaps the box's api URL port for the tileserver's fixed one, keeping the
// same scheme/host — the box serves both off the same address. Falls back to
// the api URL's own host when the scheme/host split unexpectedly fails to
// match (normalizeServerAddress already guarantees the `scheme://host[:port]`
// shape, so this is defensive, not a realistic path).
function deriveOffgridMapStyleUrl(apiUrl: string): string {
	const match = apiUrl.match(/^(https?):\/\/([^:/]+)(?::\d+)?$/)
	const scheme = match?.[1] ?? 'http'
	const host = match?.[2] ?? apiUrl.replace(/^https?:\/\//, '').replace(/:\d+$/, '')
	return `${scheme}://${host}:${OFFGRID_TILESERVER_PORT}/styles/basic-preview/style.json`
}

// Accepts `192.168.1.50` or `192.168.1.50:3002` — a field crew shouldn't have
// to type a scheme for a plain-HTTP LAN box with no valid TLS cert. A bare
// address still means `http://`; server-address-policy.ts keeps that local.
//
// What changed is that an *explicitly typed* scheme is now kept. It used to
// be stripped and replaced by `http://`, which made an HTTPS-served box unreachable
// even by typing its full URL: there was no way at all to express "this one is
// HTTPS". Only `http`/`https` are recognised as schemes; anything else is treated as
// part of the host, so a bare IPv4 with a port (`10.0.2.2:3002`) is never mistaken
// for one.
export function normalizeServerAddress(input: string): string {
	const trimmed = input.trim()
	const schemeMatch = trimmed.match(/^(https?):\/\/(.*)$/)
	const scheme = schemeMatch ? schemeMatch[1] : 'http'
	const rest = (schemeMatch ? schemeMatch[2] : trimmed).replace(/\/+$/, '')
	const hasPort = /:\d+$/.test(rest)
	return `${scheme}://${hasPort ? rest : `${rest}:${DEFAULT_API_PORT}`}`
}

// The "Utiliser ce serveur" button's activation rule, extracted pure so
// the picker's apparent state and its actual actionability can never drift, and so
// the rule is tested without a render: off-grid is nothing without an address,
// every other profile has a working default. Trims so a whitespace-only off-grid
// address stays inert; A public address in plain HTTP is inert too.
export function canUseServerSelection(selectedId: ServerProfileId, offgridAddress: string) {
	if (selectedId !== 'offgrid') return true
	const trimmed = offgridAddress.trim()
	return trimmed.length > 0 && !isRefusedPlainHttp(normalizeServerAddress(trimmed))
}

export interface StoredServerSelection {
	profileId: ServerProfileId
	offgridAddress: string
	// Empty means "use DEFAULT_LOCAL_API_URL", i.e. the behaviour every dev
	// had before this setting existed.
	localAddress: string
	// "Mon serveur": the address typed, plus what the instance announced when it
	// was validated (kept so the profile resolves with no network round trip at launch).
	customAddress: string
	customWebOrigin: string
	customMapStyleUrl: string
}

const STORAGE_KEY = 'faufil-field-server-profile'

// Not a secret, so AsyncStorage; the session token stays Keychain-only (auth-client.ts).
export function defaultSelection(): StoredServerSelection {
	return {
		profileId: __DEV__ ? 'local' : 'production',
		offgridAddress: '',
		localAddress: '',
		customAddress: '',
		customWebOrigin: '',
		customMapStyleUrl: '',
	}
}

export async function loadStoredSelection(): Promise<StoredServerSelection> {
	try {
		const raw = await AsyncStorage.getItem(STORAGE_KEY)
		if (!raw) return defaultSelection()
		const parsed = JSON.parse(raw) as Partial<StoredServerSelection>
		return {
			profileId: parsed.profileId ?? defaultSelection().profileId,
			offgridAddress: parsed.offgridAddress ?? '',
			// Absent from anything persisted by older versions — an existing install reads
			// back as "no override", i.e. unchanged behaviour.
			localAddress: parsed.localAddress ?? '',
			// Absent from anything persisted by older versions.
			customAddress: parsed.customAddress ?? '',
			customWebOrigin: parsed.customWebOrigin ?? '',
			customMapStyleUrl: parsed.customMapStyleUrl ?? '',
		}
	} catch {
		return defaultSelection()
	}
}

export async function persistSelection(selection: StoredServerSelection): Promise<void> {
	await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(selection))
}

export function resolveProfile(selection: StoredServerSelection): ServerProfile {
	if (selection.profileId === 'local') return buildLocalProfile(selection.localAddress)
	if (selection.profileId === 'offgrid' && selection.offgridAddress) {
		return buildOffgridProfile(selection.offgridAddress)
	}
	if (selection.profileId === 'custom' && selection.customAddress && selection.customWebOrigin) {
		return buildCustomProfile(selection.customAddress, {
			webOrigin: selection.customWebOrigin,
			mapStyleUrl: selection.customMapStyleUrl || null,
		})
	}
	return PRODUCTION_PROFILE
}

// Provided by App.tsx, above the `key`-remounted provider tree (see its comment) so
// LoginScreen can trigger a switch from inside that subtree without resetting itself.
export interface ServerProfileContextValue {
	profile: ServerProfile
	availableProfiles: ServerProfile[]
	offgridAddress: string
	// The Local profile's API URL override; empty means the built-in default.
	localAddress: string
	// `offgrid`/`custom` need `address`, `local` takes one, `production` none;
	// `custom` also needs the validated `instance`. `carry` keeps a pending join link.
	setProfile: (
		id: ServerProfileId,
		address?: string,
		instance?: InstanceConfig,
		carry?: { pendingJoinLink: PendingJoinLink },
	) => void
	// The "Mon serveur" address, so the picker can show it back.
	customAddress: string
}

const ServerProfileContext = createContext<ServerProfileContextValue | null>(null)
export const ServerProfileProvider = ServerProfileContext.Provider

export function useServerProfile(): ServerProfileContextValue {
	const value = useContext(ServerProfileContext)
	if (!value) throw new Error('useServerProfile() called outside <ServerProfileProvider>')
	return value
}
// Null outside the provider: an avatar drawn on its own shows initials.
export function useOptionalServerProfile(): ServerProfile | null {
	return useContext(ServerProfileContext)?.profile ?? null
}
