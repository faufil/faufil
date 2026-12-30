import {
	type IconName,
	type MessageMention,
	followTextEdit,
	insertMention,
	mentionMatches,
	mentionTrigger,
	trimWithMentions,
} from '@faufil/domain'
import { useQuery } from '@tanstack/react-query'
import { Truck } from 'lucide-react-native'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ScrollView, TouchableOpacity, View } from 'react-native'

import { ICON_COMPONENTS } from '../lib/icons'
import { type FieldMentionCandidate, mentionCandidates } from '../lib/mention-candidates'
import { splitMentions } from '../lib/message-place'
import { statusTextColor } from '../lib/status-text-color'
import { useTRPC } from '../lib/trpc'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

// `@` in the composer mentions a Moyen: a marker only, the Moyen is not told. The name
// stays in clear in the text; each mention says where it is, so every edit moves or drops it.

const ROW_HEIGHT = 52
const VISIBLE_ROWS = 3 // Past this the list scrolls; on a small screen it shrinks to one row

type Selection = { start: number; end: number }

// The Moyens this phone already keeps, from the queries the map and the roster cache.
function useMentionCandidates(operationId: string): FieldMentionCandidate[] {
	const trpc = useTRPC()
	const { data: positions } = useQuery(
		trpc.position.listMyOrganizationCurrentAssets.queryOptions({ operationId }),
	)
	const { data: roster } = useQuery(
		trpc.assignment.listMyOrganizationRoster.queryOptions({ operationId }),
	)
	return useMemo(
		() => mentionCandidates({ roster: roster ?? [], positions: positions ?? [] }),
		[roster, positions],
	)
}

type OnPick = (candidate: FieldMentionCandidate) => void

// The field's text, mentions and list. Spread `inputProps` on the TextInput, show `list`
// above the composer, and send what `sendable` gives.
export function useComposerMentions(
	operationId: string,
	text: string,
	onChangeText: (text: string) => void,
) {
	const styles = useStyles()
	const [mentions, setMentions] = useState<MessageMention[]>([])
	const [caret, setCaret] = useState<number | null>(null)
	// Set once after a choice so the caret lands after the name, then left to the field.
	const [selection, setSelection] = useState<Selection | undefined>()

	const at = caret === null ? null : Math.min(caret, text.length)
	const trigger = at === null ? null : mentionTrigger(text, at, mentions)

	function change(next: string) {
		// The caret of the new text is not known yet on every platform: the diff alone decides.
		setMentions(followTextEdit(text, next, mentions))
		onChangeText(next)
	}

	function choose(candidate: FieldMentionCandidate) {
		if (!trigger || at === null) return
		const result = insertMention(text, mentions, trigger, at, candidate)
		setMentions(result.mentions)
		setCaret(result.caret)
		setSelection({ start: result.caret, end: result.caret })
		onChangeText(result.text)
	}

	// The chosen names in bold and colour; a field without mention keeps a plain value.
	const inputProps = mentions.length
		? {
				children: (
					<Text>
						{splitMentions(text, mentions).map((segment, index) =>
							segment.assetId ? (
								// biome-ignore lint/suspicious/noArrayIndexKey: segments are positional
								<Text key={index} style={styles.mention}>
									{segment.text}
								</Text>
							) : (
								segment.text
							),
						)}
					</Text>
				),
			}
		: { value: text }

	return {
		sendable: () => {
			const sent = trimWithMentions(text, mentions)
			return { text: sent.text, mentions: sent.mentions.length ? sent.mentions : undefined }
		},
		reset: () => {
			setMentions([])
			onChangeText('')
		},
		inputProps: {
			...inputProps,
			selection,
			onChangeText: change,
			onSelectionChange: (event: { nativeEvent: { selection: Selection } }) => {
				setCaret(event.nativeEvent.selection.end)
				setSelection(undefined)
			},
		},
		list: trigger ? (
			<MentionList operationId={operationId} query={trigger.query} onPick={choose} />
		) : null,
	}
}

// Mounted only while an `@` is being completed; nothing when no Moyen matches.
function MentionList({
	operationId,
	query,
	onPick,
}: {
	operationId: string
	query: string
	onPick: OnPick
}) {
	const styles = useStyles()
	const { t, i18n } = useTranslation()
	const candidates = useMentionCandidates(operationId)
	const matches = mentionMatches(candidates, query, i18n.language)
	if (matches.length === 0) return null
	return (
		<View style={styles.list} testID="composer-mention-list">
			{/* `always`: a touch on a row chooses it without closing the keyboard first. */}
			<ScrollView
				keyboardShouldPersistTaps="always"
				style={styles.scroll}
				accessibilityLabel={t('field.messages.mention.list')}
			>
				{matches.map((candidate) => (
					<MentionRow key={candidate.id} candidate={candidate} onPick={onPick} />
				))}
			</ScrollView>
		</View>
	)
}

// A Moyen's icon in its Status colour, its name, its Équipe.
function MentionRow({
	candidate,
	onPick,
}: {
	candidate: FieldMentionCandidate
	onPick: OnPick
}) {
	const styles = useStyles()
	const { colors, scheme } = useTheme()
	const Icon = ICON_COMPONENTS[candidate.icon as IconName] ?? Truck
	const tint = candidate.color
		? statusTextColor(candidate.color, scheme, colors)
		: colors.strongIcon
	return (
		<TouchableOpacity
			style={styles.row}
			onPress={() => onPick(candidate)}
			accessibilityRole="button"
			accessibilityLabel={[candidate.name, candidate.teamName].filter(Boolean).join(', ')}
			testID={`composer-mention-${candidate.id}`}
		>
			<Icon size={22} color={tint} />
			<Text style={styles.name} numberOfLines={1}>
				{candidate.name}
			</Text>
			{candidate.teamName ? (
				<Text style={styles.team} numberOfLines={1}>
					{candidate.teamName}
				</Text>
			) : null}
		</TouchableOpacity>
	)
}

const useStyles = themedStyles((colors) => ({
	mention: { fontFamily: fontFamily.semibold, color: colors.primaryStrong },
	list: {
		borderWidth: 1,
		borderColor: colors.border,
		borderRadius: radius.lg,
		backgroundColor: colors.card,
		paddingVertical: spacing[1],
		overflow: 'hidden',
		// Gives way before the field does, so the field stays above the keyboard.
		flexShrink: 1,
		minHeight: ROW_HEIGHT + spacing[1] * 2,
	},
	scroll: { maxHeight: ROW_HEIGHT * VISIBLE_ROWS },
	row: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		height: ROW_HEIGHT,
		paddingHorizontal: spacing[4],
	},
	name: {
		flex: 1,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
	},
	team: { maxWidth: '40%', fontSize: fontSize.sm, color: colors.mutedForeground },
}))
