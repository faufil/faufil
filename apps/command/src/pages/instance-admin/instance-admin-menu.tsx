import { Link, useLocation } from '@tanstack/react-router'
import { Menu } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
	NAV_ENTRY_ACTIVE_CLASS,
	NAV_ENTRY_CLASS,
	NavEntryBody,
	NavGroup,
} from '@/components/sidebar-nav'
import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from '@/components/ui/dialog'
import { NAV_GROUPS, type NavEntryDef, activeNavEntry } from '@/lib/instance-admin-nav'
import { cn } from '@/lib/utils'

import { useInstanceAdminNavCounts } from './use-instance-admin-nav-counts'

// The menu on a desktop: a 248 px column that scrolls on its own when the screen is short.
export function InstanceAdminSidebar() {
	const { t } = useTranslation()
	return (
		<nav
			aria-label={t('instanceAdmin.title')}
			className="flex w-[248px] shrink-0 flex-col overflow-y-auto border-r bg-sidebar p-2.5"
		>
			<p className="font-heading px-2.5 pt-2 pb-1 font-semibold">{t('instanceAdmin.title')}</p>
			<InstanceAdminNavEntries />
		</nav>
	)
}

// On a phone, a button opens the menu full screen. An entry or Échap closes it.
export function InstanceAdminPhoneMenu() {
	const { t } = useTranslation()
	const [open, setOpen] = useState(false)
	const pathname = useLocation({ select: (location) => location.pathname })
	useEffect(() => {
		if (pathname) setOpen(false)
	}, [pathname])

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				<Button variant="outline" className="min-h-11 w-full min-w-0 justify-start">
					<Menu aria-hidden />
					<span className="truncate">{t('instanceAdmin.nav.open')}</span>
				</Button>
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{t('instanceAdmin.title')}</DialogTitle>
				</DialogHeader>
				{/* Entries grow to a 44 px touch target. */}
				<nav
					aria-label={t('instanceAdmin.title')}
					className="flex flex-col [&_a]:min-h-11 [&_a]:text-base"
				>
					<InstanceAdminNavEntries />
				</nav>
			</DialogContent>
		</Dialog>
	)
}

function InstanceAdminNavEntries() {
	const { t } = useTranslation()
	const pathname = useLocation({ select: (location) => location.pathname })
	const active = activeNavEntry(pathname)
	const counts = useInstanceAdminNavCounts()

	return (
		<>
			{NAV_GROUPS.map((group) => {
				const entries = group.entries.map((entry) => (
					<InstanceAdminNavEntry
						key={entry.to}
						entry={entry}
						isActive={entry === active}
						count={entry.countKey ? counts[entry.countKey] : undefined}
					/>
				))
				return group.titleKey ? (
					<NavGroup key={group.key} title={t(group.titleKey)}>
						{entries}
					</NavGroup>
				) : (
					<div key={group.key} className="mt-1 flex flex-col">
						{entries}
					</div>
				)
			})}
		</>
	)
}

function InstanceAdminNavEntry({
	entry,
	isActive,
	count,
}: {
	entry: NavEntryDef
	isActive: boolean
	count: number | undefined
}) {
	const { t } = useTranslation()
	return (
		<Link
			to={entry.to}
			className={cn(NAV_ENTRY_CLASS, isActive && NAV_ENTRY_ACTIVE_CLASS)}
			// TanStack marks a link active on any address under it, lighting Organisations on
			// Invitations and the Vue d'ensemble everywhere. The longest matching entry is the
			// active one; every other entry asks for an exact match, never met here.
			activeOptions={{ exact: !isActive, includeSearch: false }}
			aria-current={isActive ? 'page' : undefined}
		>
			<NavEntryBody
				icon={entry.icon}
				label={t(entry.labelKey)}
				trailing={
					count !== undefined && entry.countKey === 'feedback' ? (
						<span className="inline-flex min-w-5 justify-center rounded-full bg-warning/25 px-1.5 font-semibold text-foreground">
							{count}
						</span>
					) : (
						count
					)
				}
			/>
		</Link>
	)
}
