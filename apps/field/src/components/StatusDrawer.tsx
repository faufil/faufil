import type { AssetStatusCode } from '@faufil/domain'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { resolveAssetStatusLabel } from '../lib/asset-status-label'
import { ASSET_STATUS_CODE_ORDER, isLocked } from '../lib/status-drawer-logic'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { BottomSheet } from './BottomSheet'
import { SubmitButton } from './SubmitButton'
import { Text } from './Text'

export interface StatusRow {
	id: string
	code: AssetStatusCode | null
	// Nullable override: null = "not customized" (resolved per
	// locale via `code`), non-null = verbatim (see resolveAssetStatusLabel).
	label: string | null
	color: string
}

interface Props {
	visible: boolean
	onClose: () => void
	statuses: StatusRow[]
	currentCode: AssetStatusCode | null
	disabled?: boolean
	// Pick a plain status, or the `unavailable` pause. `unavailable`
	// is now an indefinite Pause applied in one tap (no duration step), so it goes
	// through here like any other status.
	onSelectStatusId: (statusId: string) => void
	// out_of_service off-ramp: confirmed the destructive action.
	onConfirmOutOfService: () => void
}

type DrawerView = 'list' | 'confirm'

// Append an 8-bit alpha suffix to a `#rrggbb` status colour for a faint card
// fill (RN accepts `#rrggbbaa`). Falls back to the untinted colour for any
// non-6-hex value rather than producing an invalid string.
function withAlpha(color: string, alpha: string): string {
	return /^#[0-9a-fA-F]{6}$/.test(color) ? `${color}${alpha}` : color
}

// The « Moi » status drawer: a bottom sheet. The list teaches auto-vs-manual
// (recommended up top, mission-driven statuses greyed, the off-ramps as explicit
// actions); `unavailable` applies straight away (an indefinite Pause, no
// duration step), only `out_of_service` still routes to a destructive confirm.
export function StatusDrawer({
	visible,
	onClose,
	statuses,
	currentCode,
	disabled,
	onSelectStatusId,
	onConfirmOutOfService,
}: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const [view, setView] = useState<DrawerView>('list')

	// Reopen on the list view, not on a stale sub-flow.
	useEffect(() => {
		if (visible) setView('list')
	}, [visible])

	const byCode = new Map<AssetStatusCode, StatusRow>()
	for (const status of statuses) {
		if (status.code) byCode.set(status.code, status)
	}

	function handlePick(status: StatusRow) {
		if (status.code === 'out_of_service') {
			setView('confirm')
			return
		}
		onSelectStatusId(status.id)
		onClose()
	}

	// A single flat list in `ASSET_STATUS_CODE_ORDER`, no section
	// titles: the old "Recommandé"/"Piloté par la mission"/"Actions" grouping
	// is gone, and the current status sits *in* the list (highlighted) rather
	// than pulled out into its own "ACTUEL" row above it. `isLocked` still gates
	// which mission-driven rows stay non-tappable/greyed — the machine
	// doesn't change, only the rendering. A `currentCode` of `null` (a
	// from-scratch custom status) degrades every row to plain/tappable, the
	// same fallback the old sectioned version used.
	function renderStatusItem(code: AssetStatusCode) {
		const status = byCode.get(code)
		if (!status) return null
		const isCurrent = code === currentCode
		const locked = !isCurrent && currentCode != null && isLocked(currentCode, code)
		const label = resolveAssetStatusLabel(t, status)
		// No dotted-underline term decoration on "Indisponible": the design
		// reserves that treatment for a term mentioned in passing, not one that
		// *is* the choice being made. The Pause consequence it used to hide behind
		// a tap now lives in clear, in this very description.
		const description = locked
			? t('field.asset.status.autoHint')
			: t(`field.asset.status.descriptions.${code}`)
		// follow-up (maquette fidelity) — tint each actionable card by its own
		// status colour rather than a single uniform green: `active` reads green,
		// `unavailable` amber, `out_of_service` red, matching the dot. The current
		// status gets the strongest fill + its own border (§2's "mis en évidence");
		// every other tappable row gets a faint one. Locked (mission-driven) stays
		// greyed, no colour, so auto ≠ actionable.
		const tint = locked
			? null
			: {
					borderColor: status.color,
					backgroundColor: withAlpha(status.color, isCurrent ? '1f' : '0d'),
				}
		return (
			<TouchableOpacity
				key={code}
				style={[styles.item, locked && styles.itemLocked, isCurrent && styles.itemCurrent, tint]}
				onPress={() => handlePick(status)}
				disabled={disabled || locked || isCurrent}
				accessibilityRole="button"
				// The current status is already chosen, not unavailable: folding
				// `isCurrent` into `disabled` (its previous shape) had a screen reader
				// announce it "indisponible" the same as a mission-locked row, when it's
				// simply the selection already in effect. `selected` carries that instead;
				// `disabled` now means only what a mission-driven or already-current row
				// visually greys — a real "you cannot pick this one" state.
				accessibilityState={{ selected: isCurrent, disabled: disabled || locked }}
				accessibilityLabel={label}
			>
				<View style={[styles.dot, { backgroundColor: status.color }]} />
				<View style={styles.itemText}>
					<Text style={styles.itemLabel}>{label}</Text>
					<Text style={styles.itemDescription}>{description}</Text>
				</View>
			</TouchableOpacity>
		)
	}

	return (
		<BottomSheet visible={visible} onClose={onClose}>
			{view === 'list' && (
				<>
					<View style={styles.header}>
						<Text style={styles.title}>{t('field.asset.status.drawerTitle')}</Text>
						<Text style={styles.subtitle}>{t('field.asset.status.drawerSubtitle')}</Text>
					</View>
					<View style={styles.list}>{ASSET_STATUS_CODE_ORDER.map(renderStatusItem)}</View>
				</>
			)}

			{view === 'confirm' && (
				<>
					<Text style={styles.title}>{t('field.asset.status.confirmTitle')}</Text>
					<Text style={styles.subtitle}>{t('field.asset.status.descriptions.out_of_service')}</Text>
					{/* `disabled` here is the drawer's own transient "a status
					    change is in flight" flag (see AssetScreen's `statusSubmitting`),
					    not a durable permission gate, so it drives `submitting` (spinner,
					    background unchanged) rather than `disabled` (a dimmed durable
					    style, unused here — this confirm button has no such state). */}
					<SubmitButton
						label={t('common.confirm')}
						submitting={disabled}
						onPress={() => {
							onConfirmOutOfService()
							onClose()
						}}
						style={styles.destructiveButton}
						textStyle={styles.destructiveButtonText}
						indicatorColor={colors.destructiveForeground}
					/>
					<TouchableOpacity
						style={styles.secondaryButton}
						onPress={() => setView('list')}
						accessibilityRole="button"
					>
						<Text style={styles.secondaryButtonText}>{t('common.cancel')}</Text>
					</TouchableOpacity>
				</>
			)}
		</BottomSheet>
	)
}

const useStyles = themedStyles((colors) => ({
	header: { gap: spacing[1] },
	title: {
		fontSize: fontSize.lg,
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
	},
	subtitle: { fontSize: fontSize.sm, color: colors.mutedForeground },
	// One flat list, no section titles.
	list: { gap: spacing[2] },
	item: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		minHeight: 48,
		paddingVertical: spacing[2],
		paddingHorizontal: spacing[3],
		borderRadius: radius.md,
		borderWidth: 1,
		borderColor: colors.border,
	},
	itemLocked: { opacity: 0.65 },
	// The current status, highlighted in place instead of a separate
	// "ACTUEL" row above the list: a thicker border on top of the per-status tint
	// every actionable row already gets.
	itemCurrent: { borderWidth: 2 },
	dot: { width: 12, height: 12, borderRadius: 6 },
	itemText: { flex: 1, gap: spacing[1] },
	itemLabel: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
	},
	itemDescription: { fontSize: fontSize.sm, color: colors.mutedForeground },
	destructiveButton: {
		minHeight: 48,
		justifyContent: 'center',
		alignItems: 'center',
		borderRadius: radius.md,
		backgroundColor: colors.dangerFill,
	},
	destructiveButtonText: {
		color: colors.destructiveForeground,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
	},
	secondaryButton: {
		minHeight: 48,
		justifyContent: 'center',
		alignItems: 'center',
		borderRadius: radius.md,
		borderWidth: 1,
		borderColor: colors.border,
	},
	secondaryButtonText: {
		color: colors.foreground,
		fontSize: fontSize.base,
		fontFamily: fontFamily.medium,
	},
}))
