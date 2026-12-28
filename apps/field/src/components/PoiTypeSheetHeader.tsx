import { ChevronLeft, X } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { themedStyles, useTheme } from '../theme'
import { SheetTitle } from './MapSheetParts'
import { Text } from './Text'

// The header of a sheet listing POI types (planches 5 and 6): a back arrow when
// there is somewhere to go back to, the title, and the close button.
export function PoiTypeSheetHeader({
	title,
	subtitle,
	onBack,
	onClose,
}: {
	title: string
	subtitle?: string
	onBack?: () => void
	onClose: () => void
}) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	return (
		<View style={styles.header}>
			{onBack && (
				<IconButton label={t('field.addPoi.back')} onPress={onBack} testID="add-poi-back">
					<ChevronLeft size={24} color={colors.foreground} />
				</IconButton>
			)}
			<View style={styles.headerText}>
				<SheetTitle>{title}</SheetTitle>
				{subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
			</View>
			<IconButton label={t('common.close')} onPress={onClose} testID="add-poi-close">
				<X size={22} color={colors.foreground} />
			</IconButton>
		</View>
	)
}

type IconButtonProps = { label: string; onPress: () => void; testID: string; children: ReactNode }

function IconButton({ label, onPress, testID, children }: IconButtonProps) {
	const styles = useStyles()
	return (
		<TouchableOpacity
			style={styles.iconButton}
			onPress={onPress}
			accessibilityRole="button"
			accessibilityLabel={label}
			testID={testID}
		>
			{children}
		</TouchableOpacity>
	)
}

const useStyles = themedStyles((colors) => ({
	header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
	headerText: { flex: 1, minWidth: 0, gap: 2 },
	subtitle: { fontSize: 15, color: colors.mutedText },
	iconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
}))
