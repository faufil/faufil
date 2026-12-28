import type { MessageAttachment } from '@faufil/domain'
import { X } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
	ActivityIndicator,
	FlatList,
	Modal,
	TouchableOpacity,
	View,
	useWindowDimensions,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useAttachmentFile } from '../hooks/useAttachmentFile'
import { useAttachmentCache } from '../lib/message-attachment-files'
import { fontSize, spacing, themedStyles, useTheme } from '../theme'
import { AttachmentRetry } from './AttachmentRetry'
import { Text } from './Text'
import { ZoomableImage } from './ZoomableImage'

interface Props {
	images: MessageAttachment[]
	initialIndex: number
	label: string
	onClose: () => void
}

// The photos of one Message, full screen: swipe from one to the next, pinch to
// zoom. Android's Back button closes it (`onRequestClose`). Only the photo on screen and
// its neighbours are loaded at full size.
export function AttachmentImageViewer({ images, initialIndex, label, onClose }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const { width, height } = useWindowDimensions()
	const insets = useSafeAreaInsets()
	const [index, setIndex] = useState(initialIndex)
	const [zoomed, setZoomed] = useState(false)

	return (
		<Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
			<View style={styles.backdrop}>
				<FlatList
					data={images}
					keyExtractor={(image) => image.id}
					horizontal
					pagingEnabled
					scrollEnabled={!zoomed}
					showsHorizontalScrollIndicator={false}
					initialScrollIndex={initialIndex}
					getItemLayout={(_data, itemIndex) => ({
						length: width,
						offset: width * itemIndex,
						index: itemIndex,
					})}
					windowSize={3}
					initialNumToRender={1}
					maxToRenderPerBatch={1}
					onMomentumScrollEnd={(event) =>
						setIndex(Math.round(event.nativeEvent.contentOffset.x / width))
					}
					renderItem={({ item }) => (
						<ViewerPage
							image={item}
							width={width}
							height={height}
							label={label}
							onZoomChange={setZoomed}
						/>
					)}
				/>
				<View style={[styles.header, { paddingTop: insets.top + spacing[2] }]}>
					{images.length > 1 && (
						<Text style={styles.counter}>{`${index + 1} / ${images.length}`}</Text>
					)}
					<TouchableOpacity
						style={styles.close}
						onPress={onClose}
						accessibilityRole="button"
						accessibilityLabel={t('field.messages.attachment.close')}
					>
						<X size={28} color={colors.onScrim} />
					</TouchableOpacity>
				</View>
			</View>
		</Modal>
	)
}

function ViewerPage({
	image,
	width,
	height,
	label,
	onZoomChange,
}: {
	image: MessageAttachment
	width: number
	height: number
	label: string
	onZoomChange: (zoomed: boolean) => void
}) {
	const styles = useStyles()
	const { colors } = useTheme()
	const cache = useAttachmentCache()
	const { state, retry } = useAttachmentFile(cache, image, 'main')
	return (
		<View style={[styles.page, { width, height }]} accessible accessibilityLabel={label}>
			{state.status === 'loading' && <ActivityIndicator color={colors.onScrim} />}
			{state.status === 'ready' && (
				<ZoomableImage uri={state.uri} width={width} height={height} onZoomChange={onZoomChange} />
			)}
			{(state.status === 'offline' || state.status === 'gone') && (
				<AttachmentRetry reason={state.status} onRetry={retry} inverted />
			)}
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	backdrop: { flex: 1, backgroundColor: colors.scrim },
	page: { alignItems: 'center', justifyContent: 'center' },
	header: {
		position: 'absolute',
		top: 0,
		left: 0,
		right: 0,
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'flex-end',
		paddingHorizontal: spacing[2],
		gap: spacing[2],
	},
	counter: { fontSize: fontSize.sm, color: colors.onScrim },
	close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
}))
