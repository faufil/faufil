import { Outlet, useLocation } from '@tanstack/react-router'
import { Menu } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { OrgNavEntries } from '@/components/org-sidebar-nav'
import { OrgSwitcher } from '@/components/org-switcher'
import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from '@/components/ui/dialog'

import { OrganizationBlockedBanner } from './organization-blocked-banner'

// An Organization page on a phone: the Organization on top (touch it to change),
// the menu behind a button beside it, the page on one column below. Same routes as the desktop.
export function PhoneOrganizationLayout({
	organization,
}: {
	organization: Parameters<typeof OrgSwitcher>[0]['organization'] & {
		blockedAt?: Date | string | null
	}
}) {
	const { t } = useTranslation()
	const [menuOpen, setMenuOpen] = useState(false)
	// A page chosen in the menu closes it.
	const pathname = useLocation({ select: (location) => location.pathname })
	useEffect(() => {
		if (pathname) setMenuOpen(false)
	}, [pathname])

	return (
		<div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
			<div className="flex items-center gap-2 px-4 pt-4">
				<div className="min-w-0 flex-1">
					<OrgSwitcher organization={organization} />
				</div>
				<Dialog open={menuOpen} onOpenChange={setMenuOpen}>
					<DialogTrigger asChild>
						<Button
							variant="outline"
							size="icon"
							className="size-12 shrink-0"
							aria-label={t('organizationWorkspace.nav.open')}
						>
							<Menu className="size-5" aria-hidden="true" />
						</Button>
					</DialogTrigger>
					<DialogContent>
						<DialogHeader>
							<DialogTitle>{t('organizationWorkspace.nav.label')}</DialogTitle>
						</DialogHeader>
						{/* Entries grow to a 44 px touch target. */}
						<nav
							aria-label={t('organizationWorkspace.nav.label')}
							className="flex flex-col [&_a]:min-h-11 [&_a]:text-base"
						>
							<OrgNavEntries organization={organization} />
						</nav>
					</DialogContent>
				</Dialog>
			</div>
			<div className="flex min-w-0 flex-col gap-5 px-4 pt-6 pb-8">
				<OrganizationBlockedBanner blockedAt={organization.blockedAt} />
				<Outlet />
			</div>
		</div>
	)
}
