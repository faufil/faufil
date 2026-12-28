import { useTranslation } from 'react-i18next'
import { TouchableOpacity } from 'react-native'

import { Text } from '../components/Text'
import { setMagicLinkTwoFactorPending } from '../lib/magic-link-two-factor'
import { TwoFactorChallengeForm } from './TwoFactorChallengeForm'
import { useLoginStyles } from './login-styles'

// The code step's way back (no back button on iPhone); drops a magic-link request too.
export function TwoFactorStep({ onCancel }: { onCancel?: () => void }) {
	const styles = useLoginStyles()
	const { t } = useTranslation()
	return (
		<>
			<TwoFactorChallengeForm />
			<TouchableOpacity
				style={styles.linkTarget}
				onPress={() => {
					setMagicLinkTwoFactorPending(false)
					onCancel?.()
				}}
				accessibilityRole="button"
				accessibilityLabel={t('auth.backToLogin')}
			>
				<Text style={styles.forgotPasswordLink}>{t('auth.backToLogin')}</Text>
			</TouchableOpacity>
		</>
	)
}
