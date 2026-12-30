import { Building2, ListChecks, LogOut, Moon, Settings, ShieldCheck, Sun } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { PersonAvatar } from '@/components/person-avatar'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { UserMenuLink } from '@/components/user-menu-link'
import * as WhatsNew from '@/components/whats-new/whats-new-account'
import { useSignOut } from '@/lib/use-sign-out'
import { useTheme } from '@/lib/use-theme'

// The secondary nav links. `extraItems`, what a phone's header has no room for.
type UserMenuProps = {
	user: { name: string; email: string; image: string | null }
	isInstanceManager: boolean // « Administration » shows for an Instance Manager only
	extraItems?: ReactNode
}
export function UserMenu({ user, isInstanceManager, extraItems }: UserMenuProps) {
	const { t } = useTranslation()
	const { theme, toggleTheme } = useTheme()
	const handleSignOut = useSignOut()
	const triggerRef = WhatsNew.useTriggerRef()

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<button
					ref={triggerRef}
					type="button"
					className="flex max-w-48 items-center gap-2 rounded-lg p-1 text-sm hover:bg-muted"
				>
					<WhatsNew.AvatarDot>
						<PersonAvatar name={user.name || user.email} image={user.image} />
					</WhatsNew.AvatarDot>
					<span className="truncate font-medium">{user.name || user.email}</span>
				</button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="min-w-56">
				<DropdownMenuLabel className="flex flex-col gap-0.5 font-normal">
					<span className="truncate font-medium text-foreground">{user.name}</span>
					<span className="truncate">{user.email}</span>
				</DropdownMenuLabel>
				<DropdownMenuSeparator />
				<UserMenuLink to="/organizations" icon={Building2} label={t('organizations.navLink')} />
				<UserMenuLink to="/my-operations" icon={ListChecks} label={t('myOperations.navLink')} />
				{isInstanceManager && (
					<UserMenuLink
						to="/instance-admin"
						icon={ShieldCheck}
						label={t('instanceAdmin.navLink')}
					/>
				)}
				<DropdownMenuSeparator />
				<UserMenuLink to="/profile" icon={Settings} label={t('nav.settings')} />
				<DropdownMenuItem onSelect={toggleTheme}>
					{theme === 'dark' ? <Sun /> : <Moon />}
					{theme === 'dark' ? t('nav.lightMode') : t('nav.darkMode')}
				</DropdownMenuItem>
				<WhatsNew.MenuItem />
				{extraItems}
				<DropdownMenuSeparator />
				<DropdownMenuItem variant="destructive" onSelect={handleSignOut}>
					<LogOut />
					{t('nav.logout')}
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	)
}
