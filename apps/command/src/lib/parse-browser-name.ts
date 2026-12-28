// The "Retours à traiter" card shows a command-app report's browser
// (never for field, which has no browser). No existing reader parses this:
// feedback-inbox-page.tsx renders the raw `userAgent` string, session-list.tsx
// does the same for a login session. Order matters — Edge and Chrome both carry
// "Safari" and "Chrome" tokens in their UA, so the more specific match must run
// first.
export function parseBrowserName(userAgent: string | null): string | null {
	if (!userAgent) return null
	if (/Edg\//.test(userAgent)) return 'Edge'
	if (/Firefox\//.test(userAgent)) return 'Firefox'
	if (/Chrome\/|CriOS\//.test(userAgent)) return 'Chrome'
	if (/Safari\//.test(userAgent)) return 'Safari'
	return null
}
