// The Coordination panel's compact view, one value for every
// Operation, kept in the browser. Only the operator's toggle changes it.
import { useState } from 'react'

const STORAGE_KEY = 'faufil-coordination-compact'

export function useCompactView() {
	const [compact, setCompact] = useState(() => window.localStorage.getItem(STORAGE_KEY) === 'true')

	function toggleCompact() {
		window.localStorage.setItem(STORAGE_KEY, String(!compact))
		setCompact(!compact)
	}

	return { compact, toggleCompact }
}
