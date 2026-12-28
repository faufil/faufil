import { Link } from '@tanstack/react-router'
import type { LinkProps } from '@tanstack/react-router'
import { SearchX } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

// Nothing ever replaced TanStack Router's default `notFoundComponent`:
// an unmatched URL rendered the raw, unstyled, English text "Not Found", with
// the rest of the app's chrome (header, sidebar, breadcrumb) still showing
// around it. Wired as the router's `defaultNotFoundComponent` for that case
// (router.tsx), and rendered directly wherever a *data* lookup answers "does
// not exist" — an Organization or Operation id that no longer resolves — so
// both cases share the one message instead of the data path falling through to
// a blank pane (the previous `if (!x) return null`).
//
// `backLink`/`backLabel` default to the organizations list (the always-valid
// fallback, e.g. an Organization/Operation id that no longer exists at all),
// but router.tsx overrides them per-route to the current Organization/
// Operation when an unmatched *sub*-path is the only thing missing (the case
// the issue actually reported: a bad tab under a real Organization) — a more
// useful "back" than bouncing all the way out. `backLink` takes the full
// typed `to`/`params` pair (not a pre-built string) so a parameterized route
// still gets router-checked.
export function RouteNotFound({
	backLink = { to: '/' },
	backLabel,
}: {
	backLink?: Pick<LinkProps, 'to' | 'params'>
	backLabel?: string
}) {
	const { t } = useTranslation()

	return (
		<div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
			<SearchX className="size-8 text-muted-foreground" />
			<div className="space-y-1">
				<p className="font-medium text-sm">{t('common.notFoundTitle')}</p>
				<p className="text-muted-foreground text-xs">{t('common.notFoundBody')}</p>
			</div>
			<Button variant="outline" size="sm" asChild>
				<Link {...backLink}>{backLabel ?? t('common.notFoundBackHome')}</Link>
			</Button>
		</div>
	)
}
