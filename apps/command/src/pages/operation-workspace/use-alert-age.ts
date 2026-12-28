import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

const MINUTE_MS = 60_000

export function formatClock(iso: string, language: string): string {
	return new Date(iso).toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' })
}

// How long ago an Alerte opened, kept current while it stays on screen.
export function useAlertAge(): (iso: string) => string {
	const { t } = useTranslation()
	const [now, setNow] = useState(() => Date.now())

	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), 30_000)
		return () => clearInterval(timer)
	}, [])

	return (iso) => {
		const minutes = Math.max(0, Math.floor((now - Date.parse(iso)) / MINUTE_MS))
		return minutes < 1
			? t('workspace.alerts.justNow')
			: t('workspace.alerts.minutesAgo', { count: minutes })
	}
}
