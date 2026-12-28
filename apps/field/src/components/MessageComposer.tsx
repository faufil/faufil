import { MAX_MESSAGE_ATTACHMENTS, generateId } from '@faufil/domain'
import { Paperclip, Send } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { useComposerFiles } from '../hooks/useComposerFiles'
import type { FieldOutboxApi } from '../hooks/useFieldOutbox'
import { useMessageDraft } from '../hooks/useMessageDraft'
import { type DraftFile, extensionOf, toQueuedAttachment } from '../lib/composer-files'
import type { LocationReading } from '../lib/location/types'
import { type ChannelKind, channelWriteTarget } from '../lib/message-channels'
import type { MessageSendEntry } from '../lib/poi-outbox'
import { genericFailureMessageKey } from '../lib/poi-outbox-drain'
import { deleteQueuedFiles, stageQueuedFile } from '../lib/queued-attachment-files'
import { fontSize, spacing, themedStyles, useTheme } from '../theme'
import { AttachMenuSheet } from './AttachMenuSheet'
import { ComposerFiles } from './ComposerFiles'
import { ComposerQuote } from './ComposerQuote'
import { NoAssetComposerNotice } from './NoAssetPrompts'
import { Text, TextInput } from './Text'

// 44×44 minimum touch target — these buttons' visual size *is* the target.
const BUTTON_SIZE = 44
// The mockup's composer text size, matching `BUBBLE_TEXT_SIZE`.
const COMPOSER_TEXT_SIZE = 14.5

interface Props {
	operationId: string
	assignment: { assetId: string; teamId: string | null } | null
	activeChannel: ChannelKind
	fieldRepliesEnabled: boolean
	outbox: FieldOutboxApi
	lastReading: LocationReading | null // The SDK's cache, never a fresh fix
	isPaused: boolean // The message leaves without a position
	replyTo: { id: string; text: string; author: string } | null
	onClearReply: () => void
	// Text, photo or reply accepted (sent or queued): the list shows it.
	onSent: () => void
}

// Moves the picked files where they wait for the network; a failure leaves none behind.
async function stageFiles(files: DraftFile[]) {
	const staged = await Promise.allSettled(
		files.map(async (file) =>
			toQueuedAttachment(
				file,
				await stageQueuedFile(file.uri, file.id, extensionOf(file.mimeType)),
			),
		),
	)
	const done = staged.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []))
	if (done.length === files.length) return done
	await deleteQueuedFiles(done)
	return null
}

// The composer of the Messages screen: citation, locked notices, files, field and send.
export function MessageComposer(props: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { operationId, assignment, activeChannel, outbox, lastReading, isPaused, replyTo } = props
	const { t } = useTranslation()
	const [draft, setDraft] = useMessageDraft(operationId)
	const composerFiles = useComposerFiles()
	const [menuOpen, setMenuOpen] = useState(false)
	// Only the brief local decision `outbox.submit` makes, never a stuck request.
	const [sending, setSending] = useState(false)
	// A refusal keeps the draft and says why; cleared on the next edit or send attempt.
	const [sendFailureKey, setSendFailureKey] = useState<string | null>(null)
	const { files } = composerFiles
	const canSend = (draft.trim().length > 0 || files.length > 0) && !sending

	async function queue(entry: MessageSendEntry): Promise<string | null> {
		if (files.length === 0) {
			const outcome = await outbox.submit(entry)
			if (outcome.kind === 'gave-up') return genericFailureMessageKey(outcome.messageKey)
			// Refused at the door (full): nothing was accepted, the draft stays.
			return outcome.kind === 'queued' && !outcome.accepted ? 'field.outbox.full' : null
		}
		// A message with files goes through its own lane, not the fast path.
		const attachments = await stageFiles(files)
		if (!attachments) return 'field.messages.files.failed.unreadable'
		if (await outbox.enqueue({ ...entry, attachments })) return null
		await deleteQueuedFiles(attachments)
		return 'field.outbox.full'
	}

	async function handleSend() {
		if (!canSend || !assignment) return
		// /§4 — the open tab is the target, a citation never widens it.
		const target = channelWriteTarget(activeChannel, assignment)
		// The cached reading, only when one exists and the Moyen isn't in Pause.
		const position =
			lastReading && !isPaused
				? {
						lat: lastReading.lat,
						lon: lastReading.lon,
						capturedAt: lastReading.capturedAt.getTime(),
					}
				: {}
		setSending(true)
		setSendFailureKey(null)
		try {
			const failure = await queue({
				id: generateId(),
				kind: 'message-send',
				operationId,
				...target,
				text: draft.trim(),
				replyToMessageId: replyTo?.id,
				...position,
				createdAt: Date.now(),
				status: 'pending',
				attempts: 0,
			})
			if (failure) {
				setSendFailureKey(failure)
				return
			}
			// Sent or queued: the write is the outbox's or the server's now, shown as a bubble.
			setDraft('')
			composerFiles.clear()
			props.onClearReply()
			props.onSent()
		} finally {
			setSending(false)
		}
	}

	return (
		<>
			{replyTo && <ComposerQuote quote={replyTo} onClear={props.onClearReply} />}

			{!assignment ? (
				<NoAssetComposerNotice /* */ />
			) : !props.fieldRepliesEnabled ? (
				<Text style={styles.lockedText}>{t('field.messages.lockedRepliesDisabled')}</Text>
			) : (
				<View style={styles.composer}>
					{/* A Pause never cancels the send, only the position. */}
					{isPaused && (
						<Text style={styles.pausedPositionNotice}>
							{t('field.messages.pausedPositionNotice')}
						</Text>
					)}
					<ComposerFiles
						files={files}
						refused={composerFiles.refused}
						cameraDenied={composerFiles.cameraDenied}
						onRemove={composerFiles.remove}
					/>
					<View style={styles.composerRow}>
						<TouchableOpacity
							style={[
								styles.attachButton,
								files.length >= MAX_MESSAGE_ATTACHMENTS && styles.disabled,
							]}
							disabled={files.length >= MAX_MESSAGE_ATTACHMENTS}
							onPress={() => setMenuOpen(true)}
							accessibilityRole="button"
							accessibilityLabel={t('field.messages.files.attach')}
							testID="composer-attach"
						>
							<Paperclip size={20} color={colors.strongIcon} />
						</TouchableOpacity>
						<TextInput
							style={styles.input}
							placeholder={t(`field.messages.composer.${activeChannel}`)}
							placeholderTextColor={colors.mutedForeground}
							value={draft}
							onChangeText={(text) => {
								setDraft(text)
								setSendFailureKey(null)
							}}
						/>
						<TouchableOpacity
							style={[styles.sendButton, !canSend && styles.disabled]}
							disabled={!canSend}
							onPress={() => void handleSend()}
							accessibilityRole="button"
							accessibilityLabel={t('field.messages.send')}
						>
							<Send size={20} color={colors.primaryForeground} />
						</TouchableOpacity>
					</View>
					{sendFailureKey && <Text style={styles.sendFailureNotice}>{t(sendFailureKey)}</Text>}
					<AttachMenuSheet
						visible={menuOpen}
						onClose={() => setMenuOpen(false)}
						onPick={(kind) => void composerFiles.pick(kind)}
					/>
				</View>
			)}
		</>
	)
}

const useStyles = themedStyles((colors) => ({
	lockedText: {
		padding: spacing[3],
		textAlign: 'center',
		fontSize: fontSize.xs,
		color: colors.mutedForeground,
	},
	composer: {
		borderTopWidth: 1,
		borderTopColor: colors.border,
		padding: spacing[3],
		gap: spacing[2],
	},
	// Informational, not an error tone: sending still works.
	pausedPositionNotice: {
		fontSize: fontSize.xs,
		color: colors.mutedForeground,
		fontStyle: 'italic',
	},
	composerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
	attachButton: {
		width: BUTTON_SIZE,
		height: BUTTON_SIZE,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
	},
	input: {
		flex: 1,
		height: 44,
		borderWidth: 1,
		// `warm[400]` (3.38:1 on `background`), a meaningful text-entry boundary.
		borderColor: colors.inputBorder,
		borderRadius: 12,
		paddingHorizontal: spacing[3],
		fontSize: COMPOSER_TEXT_SIZE,
		color: colors.foreground,
		backgroundColor: colors.inputSurface,
	},
	sendButton: {
		width: BUTTON_SIZE,
		height: BUTTON_SIZE,
		borderRadius: 12,
		backgroundColor: colors.primary,
		alignItems: 'center',
		justifyContent: 'center',
	},
	disabled: { opacity: 0.5 },
	// A refusal keeps the draft, so this reads next to the composer.
	sendFailureNotice: {
		textAlign: 'center',
		fontSize: fontSize.xs,
		color: colors.dangerText,
	},
}))
