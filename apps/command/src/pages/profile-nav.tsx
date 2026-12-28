import { Download, type LucideIcon, MonitorSmartphone, ShieldCheck, User } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

// The four rubriques of « Mon compte », in page order. Each is a section of the same
// page; the menu scrolls to it.
export const PROFILE_SECTION = {
	profile: { id: 'profil', labelKey: 'profile.sections.profile', icon: User },
	signIn: { id: 'connexion', labelKey: 'profile.sections.signIn', icon: ShieldCheck },
	devices: { id: 'appareils', labelKey: 'profile.sections.devices', icon: MonitorSmartphone },
	myData: { id: 'mes-donnees', labelKey: 'profile.sections.myData', icon: Download },
} satisfies Record<string, { id: string; labelKey: string; icon: LucideIcon }>
const PROFILE_SECTIONS = Object.values(PROFILE_SECTION)

// The rubrique whose top last crossed the upper third of the window.
function useActiveSection(): [string, (id: string) => void] {
	const [active, setActive] = useState(PROFILE_SECTIONS[0]?.id ?? '')
	useEffect(() => {
		if (typeof IntersectionObserver === 'undefined') return
		const observer = new IntersectionObserver(
			(entries) => {
				const visible = entries.filter((entry) => entry.isIntersecting)
				const top = visible.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
				if (top) setActive(top.target.id)
			},
			{ rootMargin: '0px 0px -66% 0px' },
		)
		for (const section of PROFILE_SECTIONS) {
			const element = document.getElementById(section.id)
			if (element) observer.observe(element)
		}
		return () => observer.disconnect()
	}, [])
	return [active, setActive]
}

export function AccountNav() {
	const { t } = useTranslation()
	const [active, setActive] = useActiveSection()

	return (
		<nav aria-label={t('profile.title')} className="md:w-[200px] md:shrink-0">
			<ul className="flex gap-1 overflow-x-auto md:sticky md:top-4 md:flex-col">
				{PROFILE_SECTIONS.map(({ id, labelKey, icon: Icon }) => (
					<li key={id}>
						<a
							href={`#${id}`}
							aria-current={active === id ? 'true' : undefined}
							onClick={(event) => {
								if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
								event.preventDefault()
								setActive(id)
								document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
							}}
							className={cn(
								'flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm',
								active === id
									? 'bg-primary/12 font-medium text-primary'
									: 'text-foreground hover:bg-muted',
							)}
						>
							<Icon className="size-4" aria-hidden="true" />
							{t(labelKey)}
						</a>
					</li>
				))}
			</ul>
		</nav>
	)
}
