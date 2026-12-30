import { Link, useLocation } from '@tanstack/react-router'
import { MapPin, Menu, MessageSquare, ScrollText, Truck } from 'lucide-react'
import type { ComponentType } from 'react'
import { useTranslation } from 'react-i18next'

import { useTitleContext } from '@/lib/document-title'

import { formatUnreadBadge } from '../unread-messages-helpers'
import { useUnreadMessagesCount } from '../use-unread-messages'
import { PhoneTabFace, phoneTabClass } from './phone-tab-face'
import { PHONE_BAR_TABS, type PhoneBarTab, phoneBarTab } from './phone-tabs'

// One row per tab of the bar, in the order of PHONE_BAR_TABS.
const TABS: Record<
	PhoneBarTab,
	{ to: string; icon: ComponentType<{ className?: string }>; label: string }
> = {
	equipes: { to: '/operations/$operationId/equipes', icon: Truck, label: 'workspace.tabs.equipes' },
	poi: { to: '/operations/$operationId/poi', icon: MapPin, label: 'workspace.phone.tabs.poi' },
	messages: {
		to: '/operations/$operationId/messages',
		icon: MessageSquare,
		label: 'workspace.tabs.messages',
	},
	journal: {
		to: '/operations/$operationId/journal',
		icon: ScrollText,
		label: 'workspace.tabs.journal',
	},
	plus: { to: '/operations/$operationId/plus', icon: Menu, label: 'workspace.phone.tabs.plus' },
}

// The phone's bottom bar, in place of the icon rail. Five named links, the
// active one announced (`aria-current`), each at least 44 px high. The camera travels in the
// address from one tab to the next, as with the rail.
export function PhoneTabBar({
	operationId,
	operationName,
	onTab,
}: {
	operationId: string
	operationName: string
	onTab?: () => void // Touching a tab closes « Mesurer », the current one too
}) {
	const { t } = useTranslation()
	const active = useLocation({ select: (l) => phoneBarTab(l.pathname) })
	// The rail is not mounted here: the bar keeps the unread count in the browser title.
	const unread = useUnreadMessagesCount(operationId)
	useTitleContext(operationName, unread)
	const badge = formatUnreadBadge(unread)

	return (
		<nav
			aria-label={t('workspace.phone.tabBar')}
			className="flex shrink-0 border-t bg-card pb-[env(safe-area-inset-bottom)]"
		>
			{PHONE_BAR_TABS.map((tab) => {
				const { to, icon: Icon, label } = TABS[tab]
				const isActive = tab === active
				const tabBadge = tab === 'messages' ? badge : null
				return (
					<Link
						key={tab}
						to={to as '/operations/$operationId/equipes'}
						params={{ operationId }}
						search={(prev) => prev}
						aria-current={isActive ? 'page' : undefined}
						aria-label={
							tabBadge ? t('workspace.rail.messagesUnread', { count: unread }) : undefined
						}
						data-testid={`phone-tab-${tab}`}
						onClick={onTab}
						className={phoneTabClass(isActive)}
					>
						<PhoneTabFace icon={Icon} label={t(label)} isActive={isActive} badge={tabBadge} />
					</Link>
				)
			})}
		</nav>
	)
}
