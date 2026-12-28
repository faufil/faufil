import type { TextInputProps } from 'react-native'

// Without `autoCorrect` and `spellCheck` off, iOS underlines the typed
// address as a spelling mistake and may "correct" it. Spread into every field that
// takes an e-mail address.
export const EMAIL_INPUT_PROPS = {
	autoCapitalize: 'none',
	keyboardType: 'email-address',
	autoCorrect: false,
	spellCheck: false,
} as const satisfies TextInputProps
