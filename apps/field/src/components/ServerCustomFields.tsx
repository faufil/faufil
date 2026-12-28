import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Text, TextInput } from './Text'

import {
	type InstanceConfig,
	type InstanceConfigResult,
	fetchInstanceConfig,
} from '../lib/server-profile-custom'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'

type CustomFailure = Extract<InstanceConfigResult, { ok: false }>['reason']

const FAILURE_KEY: Record<CustomFailure, string> = {
	'invalid-address': 'auth.serverCustomInvalid',
	unreachable: 'auth.serverCustomUnreachable',
	'not-navis': 'auth.serverCustomNotNavis',
}

// "Mon serveur": the address is checked against the instance itself
// (`fetchInstanceConfig`) before it is saved, so an unreachable or non-Faufil address
// is reported in the picker, not as a sign-in failure later.
export function useCustomServerCheck() {
	const [checking, setChecking] = useState(false)
	const [failure, setFailure] = useState<CustomFailure | null>(null)

	const clearFailure = useCallback(() => setFailure(null), [])

	async function check(address: string): Promise<InstanceConfig | null> {
		setChecking(true)
		setFailure(null)
		const result = await fetchInstanceConfig(address)
		setChecking(false)
		if (!result.ok) {
			setFailure(result.reason)
			return null
		}
		return result.config
	}

	return { checking, failure, check, clearFailure }
}

interface Props {
	value: string
	onChange: (value: string) => void
	checking: boolean
	failure: CustomFailure | null
}

export function ServerCustomFields({ value, onChange, checking, failure }: Props) {
	const styles = useServerFieldStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	return (
		<>
			<Text style={styles.inputLabel}>{t('auth.serverCustomAddress')}</Text>
			<TextInput
				style={styles.input}
				placeholder={t('auth.serverCustomPlaceholder')}
				placeholderTextColor={colors.mutedForeground}
				accessibilityLabel={t('auth.serverCustomAddress')}
				autoCapitalize="none"
				autoCorrect={false}
				keyboardType="url"
				value={value}
				onChangeText={onChange}
			/>
			{checking ? <Text style={styles.inputLabel}>{t('auth.serverCustomChecking')}</Text> : null}
			{failure ? <Text style={styles.reason}>{t(FAILURE_KEY[failure])}</Text> : null}
		</>
	)
}

// Same look as the picker's other address fields (ServerPickerModal's styles).
export const useServerFieldStyles = themedStyles((colors) => ({
	inputLabel: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.medium,
		color: colors.mutedForeground,
	},
	input: {
		borderWidth: 1,
		borderColor: colors.inputBorder,
		borderRadius: radius.md,
		padding: spacing[3],
		fontSize: fontSize.base,
		color: colors.foreground,
		backgroundColor: colors.background,
	},
	reason: { fontSize: fontSize.sm, color: colors.dangerText, marginTop: spacing[1] },
}))
