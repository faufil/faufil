import { useTranslation } from 'react-i18next'

import { mutationErrorMessage } from '@/lib/mutation-error-message'

// The shared rendering for a failed mutation's `error`, so a dialog
// can show *why* it didn't close instead of leaving the operator to guess
// from the global toast alone. One place resolving a tRPC error to copy,
// reused by every dialog that blocks its own dismissal while pending.
export function MutationErrorText({ error }: { error: unknown }) {
	const { t } = useTranslation()
	if (!error) return null
	return (
		<p role="alert" className="text-sm text-destructive">
			{mutationErrorMessage(error, t)}
		</p>
	)
}
