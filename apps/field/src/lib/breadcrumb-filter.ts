import type { Breadcrumb } from '@sentry/react-native'

// The `/instance-config` check is the one request whose address comes from outside:
// a typed "Mon serveur" or a scanned join link, before the person settles on it. Sentry
// records every fetch as a breadcrumb, URL included; this one is dropped so the address
// never reaches an error report.
export function dropServerCheckBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb | null {
	const url = breadcrumb.data?.url
	if (typeof url === 'string' && /\/instance-config(?:[?#]|$)/.test(url)) return null
	return breadcrumb
}
