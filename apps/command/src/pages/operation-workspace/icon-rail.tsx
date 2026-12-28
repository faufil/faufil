import { useLocation } from '@tanstack/react-router'
import {
	ChevronsLeft,
	ChevronsRight,
	File,
	Layers,
	MapPin,
	MessageSquare,
	Route,
	ScrollText,
	Settings,
	Truck,
} from 'lucide-react'
import type { ComponentType } from 'react'
import { useTranslation } from 'react-i18next'

import { useTitleContext } from '@/lib/document-title'
import { useRailExpanded } from '@/lib/use-rail-expanded'
import { cn } from '@/lib/utils'

import type { WorkspaceTab } from './operation-tab-link'
import { RailButton } from './rail-button'
import { RailReplayEntry } from './rail-replay-entry'
import { formatUnreadBadge } from './unread-messages-helpers'
import { useUnreadMessagesCount } from './use-unread-messages'

const TABS: { id: WorkspaceTab; icon: ComponentType<{ className?: string }> }[] = [
	{ id: 'equipes', icon: Truck },
	{ id: 'poi', icon: MapPin },
	{ id: 'routing', icon: Route },
	{ id: 'calques', icon: Layers },
	{ id: 'messages', icon: MessageSquare },
	{ id: 'files', icon: File },
	{ id: 'journal', icon: ScrollText },
]

interface IconRailProps {
	operationId: string
	operationName?: string
}

// The active tab is the route's last segment: the highlight can't diverge from the screen.
// Paramètres stays highlighted on each of its /parametres/<section> pages.
export function IconRail({ operationId, operationName }: IconRailProps) {
	const { t } = useTranslation()
	const { railExpanded, toggleRailExpanded } = useRailExpanded()
	const activeSegment = useLocation({ select: (l) => l.pathname.split('/').pop() })
	const inParametres = useLocation({ select: (l) => l.pathname.split('/').includes('parametres') })

	const labels: Record<WorkspaceTab, string> = {
		equipes: t('workspace.tabs.equipes'),
		poi: t('workspace.tabs.poi'),
		routing: t('workspace.tabs.routing'),
		calques: t('workspace.tabs.calques'),
		messages: t('workspace.tabs.messages'),
		files: t('workspace.tabs.files'),
		journal: t('workspace.tabs.journal'),
		timeTravel: t('workspace.tabs.timeTravel'),
		parametres: t('workspace.tabs.parametres'),
	}

	// Unread total, mirrored in the browser tab title, and « Messages, 3 non lus » for
	// assistive tech (the badge itself is decorative).
	const unreadMessages = useUnreadMessagesCount(operationId)
	useTitleContext(operationName, unreadMessages)
	const unreadBadge = formatUnreadBadge(unreadMessages)
	const messagesLabel = unreadBadge
		? t('workspace.rail.messagesUnread', { count: unreadMessages })
		: labels.messages

	return (
		<nav
			className={cn(
				'flex shrink-0 flex-col gap-1 border-r bg-muted/40 py-3 transition-[width]',
				railExpanded ? 'w-56 items-stretch px-2' : 'w-14 items-center',
			)}
		>
			{TABS.map(({ id, icon }) => (
				<RailButton
					key={id}
					icon={icon}
					label={labels[id]}
					ariaLabel={id === 'messages' ? messagesLabel : labels[id]}
					active={activeSegment === id}
					expanded={railExpanded}
					badge={id === 'messages' ? unreadBadge : null}
					link={{ operationId, tab: id }}
				/>
			))}
			<div className="flex-1" />
			<RailReplayEntry
				operationId={operationId}
				active={activeSegment === 'timeTravel'}
				expanded={railExpanded}
			/>
			<RailButton
				icon={Settings}
				label={labels.parametres}
				active={inParametres}
				expanded={railExpanded}
				link={{ operationId, tab: 'parametres' }}
			/>
			<div className="my-1 border-t" />
			<RailButton
				icon={railExpanded ? ChevronsLeft : ChevronsRight}
				label={t(railExpanded ? 'workspace.rail.collapse' : 'workspace.rail.expand')}
				active={false}
				pressed={railExpanded}
				expanded={railExpanded}
				onClick={toggleRailExpanded}
			/>
		</nav>
	)
}
