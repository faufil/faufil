import { Navigation } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import {
	type StyleProp,
	StyleSheet,
	type TextStyle,
	TouchableOpacity,
	type ViewStyle,
} from 'react-native'

import { Text } from './Text'

interface Props {
	style: StyleProp<ViewStyle>
	labelStyle: StyleProp<TextStyle>
	icon: { size: number; color: string }
	onPress: () => void
	// Why « Naviguer » can't be used now (a Pause), read by the screen reader.
	blockedReason?: string | null
}

// « Naviguer » of the destination card, in its compact and large text forms.
export function NavigateButton({ style, labelStyle, icon, onPress, blockedReason }: Props) {
	const { t } = useTranslation()
	const blocked = Boolean(blockedReason)
	return (
		<TouchableOpacity
			style={[style, blocked && styles.blocked]}
			onPress={onPress}
			disabled={blocked}
			accessibilityRole="button"
			accessibilityLabel={t('field.destination.navigate')}
			accessibilityHint={blockedReason ?? undefined}
			accessibilityState={{ disabled: blocked }}
			testID="destination-card-navigate"
		>
			<Navigation size={icon.size} color={icon.color} />
			<Text style={labelStyle}>{t('field.destination.navigate')}</Text>
		</TouchableOpacity>
	)
}

const styles = StyleSheet.create({ blocked: { opacity: 0.45 } })
