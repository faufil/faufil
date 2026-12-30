import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ScrollView, SectionList, TouchableOpacity, View } from 'react-native'
import { Text } from '../components/Text'

import { Avatar } from '../components/Avatar'
import { OrgAvatar } from '../components/OrgAvatar'
import { Pill } from '../components/Pill'
import { QueryLoadPlaceholder } from '../components/QueryLoadPlaceholder'
import { RefreshButton } from '../components/RefreshButton'
import { SignOutConfirmSheet } from '../components/SignOutConfirmSheet'
import { useActiveOperationStatus } from '../hooks/useActiveOperationStatus'
import { useFieldSession } from '../hooks/useFieldSession'
import { useOperationOpenedNotification } from '../hooks/useOperationOpenedNotification'
import { useSafeAreaTopInset } from '../hooks/useSafeAreaTopInset'
import { useSignOut } from '../hooks/useSignOut'
import {
	type ActiveOperationStatus,
	disconnectedNoticeMessageKey,
	rowBadgeMessageKey,
} from '../lib/active-operation-status'
import { formatElapsedSince } from '../lib/elapsed'
import { resolveQueryLoadState } from '../lib/query-load-state'
import type { RouterOutputs } from '../lib/trpc'
import { useTRPC } from '../lib/trpc'
import type { RootStackParamList } from '../navigation'
import {
	type ThemeColors,
	fontFamily,
	fontSize,
	radius,
	shadow,
	spacing,
	themedStyles,
	useTheme,
} from '../theme'
import { OperationPickerOfflineCard } from './OperationPickerOfflineCard'
import { PendingInvitationsSection } from './PendingInvitationsSection'

type OperationListItem = RouterOutputs['operationMember']['listMine'][number]

// The two Operation statuses this screen ever lists (CLOSED is filtered out
// of `selectable` before this runs) become section headers instead of a pill on
// every row: the color that used to sit on each row's pill (amber/primary) now
// marks its section header once instead of repeating on every line beneath it.
const SECTION_HEADER_COLOR: Record<'PREPARING' | 'ACTIVE', keyof ThemeColors> = {
	PREPARING: 'warningStrong',
	ACTIVE: 'primaryStrong',
}

type OperationSection = {
	status: 'ACTIVE' | 'PREPARING'
	title: string
	data: OperationListItem[]
}

// The row badge's colors, keyed by `ActiveOperationStatus['kind']`.
// 'transmitting' is the fallback below rather than an entry here: it's the only kind that
// keeps the solid primary fill, and 'disconnected'/'unknown' never reach this lookup
// (rowBadgeMessageKey returns null for both, so the Pill isn't rendered at all).
const ACTIVE_BADGE_COLORS: Partial<
	Record<ActiveOperationStatus['kind'], { bg: keyof ThemeColors; fg: keyof ThemeColors }>
> = {
	// `warningForeground` (amber 900), not the near-white `primaryForeground`: the
	// tokens pair amber 500 with dark text, and white on amber 500 would not clear AA.
	paused: { bg: 'warning', fg: 'warningForeground' },
	// Silent but tracked reads as neutral, not urgent: it isn't the deliberate,
	// self-explanatory Pause, and dressing an unexplained silence up as a warning would
	// overclaim what the device actually knows.
	'tracked-silent': { bg: 'muted', fg: 'mutedForeground' },
}

// One avatar per row: the owning Organization (isOwner, same
// highlight convention as apps/command's OperationCard) when there is one,
// falling back to the first participant for the edge case where the owning
// Organization was dissolved (CONTEXT.md's Operation entry) and no
// `isOwner` match remains.
function avatarOrganization(
	organizations: OperationListItem['operation']['organizations'],
): OperationListItem['operation']['organizations'][number] | undefined {
	return organizations.find((org) => org.isOwner) ?? organizations[0]
}

// "temps écoulé depuis le début de l'opération": activatedAt is null
// while still PREPARING (not started yet); for the rare ACTIVE row where a
// pre-migration Operation somehow still has no activatedAt, fall back to
// createdAt rather than showing nothing (same approximation the backfill
// migration itself used).
function elapsedLabel(
	t: ReturnType<typeof useTranslation>['t'],
	operation: OperationListItem['operation'],
): string {
	const startedAt =
		operation.activatedAt ?? (operation.status === 'ACTIVE' ? operation.createdAt : null)
	if (!startedAt) return t('field.operationPicker.notStarted')

	const elapsed = formatElapsedSince(new Date(startedAt))
	switch (elapsed.unit) {
		case 'minutes':
			return t('field.operationPicker.elapsedMinutes', { count: elapsed.minutes })
		case 'hoursMinutes':
			return t('field.operationPicker.elapsedHoursMinutes', {
				hours: elapsed.hours,
				minutes: elapsed.minutes,
			})
		case 'days':
			return t('field.operationPicker.elapsedDays', { count: elapsed.days })
	}
}

type Props = NativeStackScreenProps<RootStackParamList, 'OperationPicker'> & {
	// See App.tsx's RootNavigator: false only on this screen's first mount after
	// login — false on every later remount (e.g. MainTabs' back button), which is
	// what stops the auto-select from immediately bouncing the user back to Main.
	hasAutoSelected: boolean
	onAutoSelected: () => void
}

export function OperationPickerScreen({ navigation, hasAutoSelected, onAutoSelected }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const trpc = useTRPC()
	const safeAreaTopInset = useSafeAreaTopInset()
	const { session } = useFieldSession()
	// The user's identity, in the header and on the empty state (not repeated on each row).
	const userName = session?.user.name ?? ''
	const userImage = session?.user.image ?? null
	// Logout that first deregisters this device from the push registry.
	const signOut = useSignOut()
	// Both sign-out entry points open a confirmation naming what's lost (unsent entries).
	const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false)
	// A new Operation created on the PC used to only ever reach this list on an
	// explicit "Rafraîchir" tap, unlike Assignment which already propagates live.
	// `refetchInterval` is the same convention every other polling query in this app uses
	// (MapScreen/AssetScreen/MessagesScreen/MainTabs/TeamRoster, all 15s) rather than a
	// bespoke mechanism — it also covers "foreground return refreshes" for free, since
	// `focus-manager.ts` wires react-query's `focusManager` to `AppState` and
	// `refetchOnWindowFocus` (default `true`, never overridden here) fires an immediate
	// refetch the moment that focus flips back to `true`.
	const { data, status, fetchStatus, isFetching, refetch } = useQuery(
		trpc.operationMember.listMine.queryOptions(undefined, { refetchInterval: 15_000 }),
	)
	// `resolveQueryLoadState` rather than a bare `isPending` read:
	// offline, this query pauses (`fetchStatus: 'paused'`) and `isPending` alone would
	// still draw an indefinite spinner, the known offline trap.
	const loadState = resolveQueryLoadState({ status, fetchStatus })

	const { activeOperationId, activeOperationName, activeStatus } = useActiveOperationStatus()
	const disconnectedKey = disconnectedNoticeMessageKey(activeStatus)

	// No backend filter on operationMember.listMine (it returns every status) —
	// the field grilling session settled on PREPARING + ACTIVE, CLOSED excluded.
	const selectable = useMemo(
		() => (data ?? []).filter((item) => item.operation.status !== 'CLOSED'),
		[data],
	)

	// Grouped by status instead of a pill on every row. Fixed order (Active
	// before Preparing, regardless of the data) — what's already underway belongs
	// ahead of what isn't yet. A status with no Operation gets no section at all,
	// rather than an empty header followed by nothing.
	const sections = useMemo<OperationSection[]>(() => {
		const byStatus: OperationSection[] = [
			{
				status: 'ACTIVE',
				title: t('field.operationPicker.sectionActive'),
				data: selectable.filter((item) => item.operation.status === 'ACTIVE'),
			},
			{
				status: 'PREPARING',
				title: t('field.operationPicker.sectionPreparing'),
				data: selectable.filter((item) => item.operation.status === 'PREPARING'),
			},
		]
		return byStatus.filter((section) => section.data.length > 0)
	}, [selectable, t])

	useEffect(() => {
		if (hasAutoSelected) return
		if (selectable.length === 1 && selectable[0]) {
			onAutoSelected()
			navigation.replace('Main', { operationId: selectable[0].operation.id })
		}
	}, [hasAutoSelected, selectable, navigation, onAutoSelected])
	// « Opération ouverte » touched, app closed or on this list: straight to that Operation.
	useOperationOpenedNotification(null, (id) => navigation.replace('Main', { operationId: id }))

	// Amendment — resuming a tracked Operation is now decided once, at
	// the root (App.tsx's `resolveRootScreen`/`initialRouteName`), before this screen
	// ever mounts: a device tracking one opens straight on its map, network or not.
	// A `navigation.replace` fired from a `useEffect` here — this screen's old
	// `loadState === 'paused'` auto-redirect — would still let a frame of this list
	// through first, which is exactly the flicker that root-level decision exists to
	// remove. Nothing left to duplicate here; this screen only renders once resuming
	// wasn't the answer (nothing tracked) or the crew deliberately came back to it.

	if (loadState === 'loading') {
		// An ordinary in-flight fetch, not "offline": rendering the CloudOff
		// card here (this screen used to do so for every `loadState !== 'ready'`, this
		// one included) is the false "hors ligne" that flashed for ~200ms on a
		// perfectly connected phone. `resolveQueryLoadState` already tells `loading`
		// apart from `paused` for exactly this.
		return <QueryLoadPlaceholder state={loadState} onRetry={() => refetch()} />
	}

	if (loadState !== 'ready') {
		// Paused (no transport) or a real error: the Operation this
		// phone is already tracking for, if any, is known locally regardless of
		// network, so offer to resume it by name instead of a spinner or a bare
		// "reload" button offline may never satisfy. Reached only when the crew
		// deliberately navigated back here while still tracking (the cold-start case
		// is handled above this screen entirely, see the comment above) or the list
		// itself failed. Falls back to the shared placeholder (with its own retry)
		// whenever nothing is locally known to resume.
		if (activeOperationId) {
			return (
				<OperationPickerOfflineCard
					operationName={activeOperationName}
					onResume={() => navigation.replace('Main', { operationId: activeOperationId })}
					onRetry={() => refetch()}
				/>
			)
		}
		return <QueryLoadPlaceholder state={loadState} onRetry={() => refetch()} />
	}

	if (selectable.length === 0) {
		// No operation to enter yet: show who's logged in (initials avatar +
		// name, the ProfileScreen pattern) and a way out (sign out at the bottom),
		// so a responder isn't stuck on an anonymous dead end that used to force
		// joining an operation just to reach the Plus tab's sign-out.
		// The message itself no longer just states the absence: it says who's
		// responsible for ending it (the coordinator) and that the screen already
		// watches for that on its own (the refetchInterval above), so "Rafraîchir"
		// reads as a manual shortcut rather than the only way anything ever happens.
		return (
			// A new account invited to several Organizations/Operations (or
			// simply a large accessibility font scale) can stack enough lines here to
			// push the sign-out button off-screen; `style`/`contentContainerStyle` split
			// (same idiom as AssetScreen's own ScrollView) keeps today's centered layout
			// when the content fits, and only scrolls once it doesn't.
			<ScrollView
				style={styles.emptyScroll}
				contentContainerStyle={[
					styles.emptyContainer,
					{ paddingTop: safeAreaTopInset + spacing[4] },
				]}
			>
				<PendingInvitationsSection />
				<View style={styles.emptyCenter}>
					<Avatar name={userName} imageUrl={userImage} size={72} />
					{userName ? <Text style={styles.identityName}>{userName}</Text> : null}
					<Text style={styles.empty}>{t('field.operationPicker.empty')}</Text>
					<RefreshButton isFetching={isFetching} onPress={() => refetch()} />
				</View>
				{/* Demoted from a loud full-width red button to the same secondary
				    style the rest of the app uses for a destructive-but-confirmed action;
				    the confirmation sheet below now carries the danger styling. */}
				<TouchableOpacity
					style={styles.signOutButton}
					onPress={() => setSignOutConfirmOpen(true)}
					accessibilityRole="button"
					accessibilityLabel={t('field.profile.signOut')}
				>
					<Text style={styles.signOutButtonText}>{t('field.profile.signOut')}</Text>
				</TouchableOpacity>
				<SignOutConfirmSheet
					visible={signOutConfirmOpen}
					onClose={() => setSignOutConfirmOpen(false)}
					onConfirm={signOut}
				/>
			</ScrollView>
		)
	}

	return (
		<View style={[styles.container, { paddingTop: safeAreaTopInset + spacing[4] }]}>
			<View style={styles.header}>
				<Text style={styles.title}>{t('field.operationPicker.title')}</Text>
				{session?.user.name && <Text style={styles.subtitle}>{session.user.name}</Text>}
			</View>
			<PendingInvitationsSection />
			<Text style={styles.availableCount}>
				{t('field.operationPicker.availableCount', { count: selectable.length })}
			</Text>
			{/* Stated, not implied by the absence of a badge: on an app whose reason
			    to exist is position transmission, "I am transmitting nowhere" has to be
			    readable, and the list said nothing either way before. */}
			{disconnectedKey && (
				<View style={styles.disconnectedNotice}>
					<Text style={styles.disconnectedNoticeText}>{t(disconnectedKey)}</Text>
				</View>
			)}
			<SectionList
				style={styles.list}
				sections={sections}
				keyExtractor={(item) => item.operation.id}
				// The status pill that used to sit on every row now labels the
				// section governing it once, colored the same amber/primary the pill used
				// to carry. `stickySectionHeadersEnabled={false}`: a sticky header over a
				// short, rarely-scrolled list only adds visual noise.
				stickySectionHeadersEnabled={false}
				renderSectionHeader={({ section }) => (
					<Text
						style={[styles.sectionHeader, { color: colors[SECTION_HEADER_COLOR[section.status]] }]}
					>
						{section.title}
					</Text>
				)}
				renderItem={({ item }) => {
					const org = avatarOrganization(item.operation.organizations)
					// Only ever non-null for one row — App Terrain tracks exactly one
					// Operation at a time, and nothing here may suggest otherwise.
					const badgeKey = rowBadgeMessageKey(activeStatus, item.operation.id)
					return (
						<TouchableOpacity
							style={styles.row}
							onPress={() => navigation.replace('Main', { operationId: item.operation.id })}
						>
							<OrgAvatar
								name={org?.name ?? ''}
								tag={org?.tag ?? '?'}
								logoUrl={org?.logoUrl ?? null}
							/>
							<View style={styles.textColumn}>
								<Text style={styles.rowTitle} numberOfLines={1}>
									{item.operation.name}
								</Text>
								<Text style={styles.rowSecondary} numberOfLines={1}>
									{[
										org?.name,
										elapsedLabel(t, item.operation),
										t('operations.assetCount', { count: item.operation.assetCount }),
									]
										.filter(Boolean)
										.join(' · ')}
								</Text>
							</View>
							{/* The status pill that used to sit here moved to the section
							    header above; the transmission badge is now the
							    only legitimate content of `rowEnd`. */}
							{badgeKey && (
								<View style={styles.rowEnd}>
									{/* Solid fill, the high-emphasis weight AssetRow's « Vous »
									    badge already uses, because this states something about *you*: the
									    Operation this handset is transmitting on.
									    Colors keyed by `ActiveOperationStatus['kind']` via
									    `ACTIVE_BADGE_COLORS`; 'transmitting' falls back to the solid
									    primary fill, the only kind with no entry there. */}
									<Pill
										label={t(badgeKey)}
										backgroundColor={
											colors[ACTIVE_BADGE_COLORS[activeStatus.kind]?.bg ?? 'primaryDeep']
										}
										textColor={
											colors[ACTIVE_BADGE_COLORS[activeStatus.kind]?.fg ?? 'primaryForeground']
										}
									/>
								</View>
							)}
						</TouchableOpacity>
					)
				}}
			/>
			{/* sign-out also reachable from the non-empty list (as well as the
			    empty state / Plus tab). Same useSignOut flow and danger treatment.
			    Same confirmation gate + demoted style as the empty state above. */}
			<TouchableOpacity
				style={[styles.signOutButton, styles.listSignOutButton]}
				onPress={() => setSignOutConfirmOpen(true)}
				accessibilityRole="button"
				accessibilityLabel={t('field.profile.signOut')}
			>
				<Text style={styles.signOutButtonText}>{t('field.profile.signOut')}</Text>
			</TouchableOpacity>
			<SignOutConfirmSheet
				visible={signOutConfirmOpen}
				onClose={() => setSignOutConfirmOpen(false)}
				onConfirm={signOut}
			/>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	disconnectedNotice: {
		backgroundColor: colors.warningSurface,
		borderRadius: radius.md,
		paddingVertical: spacing[2],
		paddingHorizontal: spacing[3],
		marginBottom: spacing[3],
	},
	disconnectedNoticeText: {
		fontSize: fontSize.sm,
		color: colors.warningStrong,
	},
	// The two badges stack at the row's trailing edge; both are shared
	// `Pill`s, so no hand-rolled pill styles live here any more.
	rowEnd: {
		alignItems: 'flex-end',
		gap: spacing[1],
	},
	// No `paddingTop` here: the screen sets it dynamically from
	// `useSafeAreaTopInset()` (device's real safe area, not a fixed constant)
	// on the `View` itself, same convention as LoginScreen/ForgotPasswordScreen/
	// ResetPasswordScreen/JoinOperationScreen.
	container: {
		flex: 1,
		paddingHorizontal: spacing[4],
		paddingBottom: spacing[4],
		backgroundColor: colors.background,
	},
	header: { marginBottom: spacing[4] },
	title: {
		fontSize: fontSize.xl,
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
	},
	subtitle: {
		fontSize: fontSize.sm,
		color: colors.mutedForeground,
		marginTop: spacing[1],
	},
	empty: { textAlign: 'center', color: colors.mutedForeground },
	// empty-state layout: identity + message centered, sign-out pinned bottom.
	// Split into `style` (flex:1 + background, the ScrollView's own box) and
	// `contentContainerStyle` (flexGrow so it still fills/centers when short, but is
	// free to grow past the viewport and scroll once it doesn't).
	emptyScroll: { flex: 1, backgroundColor: colors.background },
	emptyContainer: {
		flexGrow: 1,
		paddingHorizontal: spacing[4],
		paddingBottom: spacing[4],
	},
	emptyCenter: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: spacing[3] },
	identityName: {
		fontSize: fontSize.lg,
		fontFamily: fontFamily.bold,
		color: colors.foreground,
	},
	// The list flexes to fill, pinning the sign-out button to the screen
	// bottom below it (rather than letting the button float mid-screen).
	list: { flex: 1 },
	// Demoted from a solid full-width red button to the same neutral
	// outline treatment as ProfileScreen's own secondary actions: it's destructive
	// (see SignOutConfirmSheet, which now carries the danger styling instead), but
	// it no longer needs to be the loudest thing on the screen to be found.
	signOutButton: {
		borderWidth: 1,
		borderColor: colors.border,
		borderRadius: radius.md,
		padding: spacing[4] - 2,
		alignItems: 'center',
	},
	listSignOutButton: { marginTop: spacing[3] },
	signOutButtonText: {
		color: colors.foreground,
		fontSize: fontSize.base,
		fontFamily: fontFamily.medium,
	},
	availableCount: {
		fontSize: fontSize.sm,
		color: colors.mutedForeground,
		marginBottom: spacing[2],
	},
	// One header per status section (« Opérations ouvertes » / « Opérations en
	// préparation »), replacing the pill that used to repeat on every row. `color` is
	// set per-section at render time (`SECTION_HEADER_COLOR`), matching the amber/
	// primary the old pill carried — legible with gloves/at arm's length, same bar as
	// `availableCount` above it.
	sectionHeader: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.heading.semibold,
		marginBottom: spacing[2],
		marginTop: spacing[3],
	},
	row: {
		// Each operation is a card on the screen's subtle background, matching
		// the "Compte" section of the Plus tab (ProfileScreen's styles.card), instead of
		// plain rows separated only by a bottom border.
		backgroundColor: colors.card,
		borderRadius: radius.lg,
		borderWidth: 1,
		borderColor: colors.border,
		...shadow.sm,
		marginBottom: spacing[3],
		paddingVertical: spacing[3] + 2,
		paddingHorizontal: spacing[3],
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
	},
	textColumn: { flex: 1, minWidth: 0 },
	rowTitle: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.medium,
		color: colors.foreground,
	},
	rowSecondary: {
		fontSize: fontSize.xs,
		color: colors.mutedForeground,
		marginTop: spacing[1],
	},
}))
