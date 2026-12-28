import { useTranslation } from 'react-i18next'
import { Text, TextInput } from './Text'

import { canUseServerSelection } from '../lib/server-profile'
import { useTheme } from '../theme'
import { useServerFieldStyles } from './ServerCustomFields'

interface Props {
	value: string
	onChange: (value: string) => void
}

// The "Boîtier local" address field. A persistent label, since the
// placeholder is gone at the first keystroke. When the address can't be used,
// say why rather than leaving a dead button: missing, or a public address in
// plain HTTP.
export function ServerOffgridFields({ value, onChange }: Props) {
	const styles = useServerFieldStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const reason = value.trim() ? 'auth.serverOffgridHttpsRequired' : 'auth.serverOffgridRequired'
	return (
		<>
			<Text style={styles.inputLabel}>{t('auth.serverOffgridAddress')}</Text>
			<TextInput
				style={styles.input}
				placeholder={t('auth.serverOffgridPlaceholder')}
				placeholderTextColor={colors.mutedForeground}
				accessibilityLabel={t('auth.serverOffgridAddress')}
				autoCapitalize="none"
				autoCorrect={false}
				keyboardType="numbers-and-punctuation"
				value={value}
				onChangeText={onChange}
			/>
			{canUseServerSelection('offgrid', value) ? null : (
				<Text style={styles.reason}>{t(reason)}</Text>
			)}
		</>
	)
}
