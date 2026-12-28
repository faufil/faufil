import { useState } from 'react'
import type { KeyboardTypeOptions } from 'react-native'

// The code typed at the two-factor step. The authenticator code is six digits,
// typed on a number pad; a backup code has letters. Switching kind starts clean: the
// last error was about the other code.
export function useTwoFactorCode() {
	const [code, setCode] = useState('')
	const [useBackupCode, setUseBackupCode] = useState(false)
	const [error, setError] = useState<string | null>(null)
	function switchCodeKind() {
		setUseBackupCode((current) => !current)
		setCode('')
		setError(null)
	}
	const keyboardType: KeyboardTypeOptions = useBackupCode ? 'default' : 'number-pad'
	return { code, setCode, useBackupCode, keyboardType, error, setError, switchCodeKind }
}
