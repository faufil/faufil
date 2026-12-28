import { useEffect, useState } from 'react'

function isDocumentVisible(): boolean {
	return typeof document === 'undefined' || document.visibilityState === 'visible'
}

// `document.visibilityState`, kept live: a hidden tab or a minimized
// window reads `false`.
export function useDocumentVisible(): boolean {
	const [visible, setVisible] = useState(isDocumentVisible)
	useEffect(() => {
		const onChange = () => setVisible(isDocumentVisible())
		document.addEventListener('visibilitychange', onChange)
		return () => document.removeEventListener('visibilitychange', onChange)
	}, [])
	return visible
}
