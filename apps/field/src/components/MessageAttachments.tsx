import type { MessageAttachment } from '@faufil/domain'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Image, StyleSheet, TouchableOpacity, View } from 'react-native'

import { useAttachmentFile } from '../hooks/useAttachmentFile'
import { imageGrid, removedLabelKey, splitAttachments } from '../lib/message-attachment-display'
import { useAttachmentCache } from '../lib/message-attachment-files'
import { fontSize, radius, spacing, themedStyles } from '../theme'
import { AttachmentImageViewer } from './AttachmentImageViewer'
import { AttachmentPdfRow } from './AttachmentPdfRow'
import { AttachmentRetry } from './AttachmentRetry'
import { Text } from './Text'

const GRID_GAP = 2
// A lone photo keeps its shape, within these bounds: a panorama stays tappable, a
// portrait does not fill the screen.
const MIN_RATIO = 0.75
const MAX_RATIO = 1.8

interface Props {
	attachments?: MessageAttachment[]
	// Who sent it and when, for the screen reader (« Photo de Robert, 10:22 »).
	author: string
	time: string
	language: string
	width: number
	isSelf: boolean
}

// A received Message's files, inside its bubble: thumbnails only (512 px), the
// full image waits for the viewer.
export function MessageAttachments({
	attachments = [],
	author,
	time,
	language,
	width,
	isSelf,
}: Props) {
	const styles = useStyles()
	const { t } = useTranslation()
	const [viewerIndex, setViewerIndex] = useState<number | null>(null)
	const { images, documents, removed } = splitAttachments(attachments)
	const { tiles, hiddenCount } = imageGrid(images)
	const single = tiles.length === 1
	const tileSize = single ? width : (width - GRID_GAP) / 2
	const photoLabel = t('field.messages.attachment.photoLabel', { author, time })
	if (attachments.length === 0) return null

	return (
		<View style={styles.container}>
			{tiles.length > 0 && (
				<View style={[styles.grid, { width }]}>
					{tiles.map((image, index) => (
						<ImageTile
							key={image.id}
							image={image}
							width={tileSize}
							height={single ? width / singleRatio(image) : tileSize}
							label={photoLabel}
							hiddenCount={index === tiles.length - 1 ? hiddenCount : 0}
							onOpen={() => setViewerIndex(index)}
						/>
					))}
				</View>
			)}
			{documents.map((document) => (
				<AttachmentPdfRow
					key={document.id}
					document={document}
					author={author}
					time={time}
					language={language}
					isSelf={isSelf}
				/>
			))}
			{removed.map((file) => (
				<Text key={file.id} style={[styles.removed, isSelf && styles.onSelf]}>
					{t(removedLabelKey(file))}
				</Text>
			))}
			{viewerIndex !== null && (
				<AttachmentImageViewer
					images={images}
					initialIndex={viewerIndex}
					label={photoLabel}
					onClose={() => setViewerIndex(null)}
				/>
			)}
		</View>
	)
}

function singleRatio(image: MessageAttachment): number {
	if (!image.width || !image.height) return 1
	return Math.min(MAX_RATIO, Math.max(MIN_RATIO, image.width / image.height))
}

interface TileProps {
	image: MessageAttachment
	width: number
	height: number
	label: string
	hiddenCount: number
	onOpen: () => void
}

function ImageTile({ image, width, height, label, hiddenCount, onOpen }: TileProps) {
	const styles = useStyles()
	const { t } = useTranslation()
	const cache = useAttachmentCache()
	const { state, retry } = useAttachmentFile(cache, image, 'thumbnail')
	const size = { width, height }

	if (state.status === 'offline' || state.status === 'gone') {
		return (
			<View style={[styles.tile, size]}>
				<AttachmentRetry reason={state.status} onRetry={retry} />
			</View>
		)
	}
	const moreLabel =
		hiddenCount > 0 ? t('field.messages.attachment.more', { count: hiddenCount }) : ''
	return (
		<TouchableOpacity
			style={[styles.tile, size]}
			onPress={onOpen}
			disabled={state.status !== 'ready'}
			accessibilityRole="imagebutton"
			accessibilityLabel={moreLabel ? `${label}, ${moreLabel}` : label}
		>
			{state.status === 'ready' && (
				<Image source={{ uri: state.uri }} style={size} resizeMode="cover" />
			)}
			{hiddenCount > 0 && <View style={styles.moreScrim} />}
			{hiddenCount > 0 && (
				<View style={styles.moreOverlay}>
					<Text style={styles.moreText}>{`+${hiddenCount}`}</Text>
				</View>
			)}
		</TouchableOpacity>
	)
}

const useStyles = themedStyles((colors) => ({
	container: { gap: spacing[1] },
	grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP },
	tile: {
		borderRadius: radius.md,
		overflow: 'hidden',
		backgroundColor: colors.muted,
		alignItems: 'center',
		justifyContent: 'center',
	},
	moreScrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim, opacity: 0.6 },
	moreOverlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
	moreText: { fontSize: fontSize.xl, color: colors.onScrim },
	removed: { fontSize: fontSize.sm, fontStyle: 'italic', color: colors.mutedForeground },
	onSelf: { color: colors.onSelfBubble },
}))
