// The public link on a phone: the bottom bar with the link's own tabs, and the
// phone Messages and Journal. No route (the tab is a state): each gets what the address does.
import { History, type LucideIcon, MapPin, MessageSquare, ScrollText, Truck } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { ThreadTarget } from '@/pages/operation-workspace/messages-panel-helpers'
import type { JournalMapTarget } from '@/pages/operation-workspace/phone/journal-map-target'
import { PhoneJournalPanel } from '@/pages/operation-workspace/phone/phone-journal-panel'
import { PhoneMessagesView } from '@/pages/operation-workspace/phone/phone-messages-panel'
import { PhoneTabFace, phoneTabClass } from '@/pages/operation-workspace/phone/phone-tab-face'

import {
	type PublicWorkspaceTab,
	usePublicOperationWorkspace,
} from './public-operation-workspace-context'

/** The link's tabs, the same on the desktop's rail and the phone's bar. */
export const TABS: { id: PublicWorkspaceTab; icon: LucideIcon }[] = [
	{ id: 'equipes', icon: Truck },
	{ id: 'poi', icon: MapPin },
	{ id: 'messages', icon: MessageSquare },
	{ id: 'journal', icon: ScrollText },
	{ id: 'timeTravel', icon: History },
]

// « Points » is the bar's short label, as in the workspace.
const LABELS = {
	equipes: 'workspace.tabs.equipes',
	poi: 'workspace.phone.tabs.poi',
	messages: 'workspace.tabs.messages',
	journal: 'workspace.tabs.journal',
	timeTravel: 'workspace.tabs.timeTravel',
} as const

export function PublicPhoneTabBar() {
	const { t } = useTranslation()
	const ws = usePublicOperationWorkspace()
	return (
		<nav
			aria-label={t('workspace.phone.tabBar')}
			className="flex shrink-0 border-t bg-card pb-[env(safe-area-inset-bottom)]"
		>
			{TABS.map(({ id, icon }) => {
				const isActive = ws.activeTab === id
				return (
					<button
						key={id}
						type="button"
						aria-current={isActive ? 'page' : undefined}
						onClick={() => ws.setActiveTab(id)}
						className={phoneTabClass(isActive)}
					>
						<PhoneTabFace icon={icon} label={t(LABELS[id])} isActive={isActive} />
					</button>
				)
			})}
		</nav>
	)
}

export function PublicPhoneMessages() {
	const ws = usePublicOperationWorkspace()
	const [selected, setSelected] = useState<ThreadTarget | null>(null)
	return (
		<PhoneMessagesView
			nav={{
				selected,
				open: setSelected,
				back: () => setSelected(null),
				goToMap: () => ws.setActiveTab('equipes'),
			}}
			operationId={ws.operationId}
			teams={ws.teams ?? []}
			assets={ws.assets ?? []}
			myMessageIdentity={ws.myMessageIdentity}
			currentUserId={ws.currentUserId}
			drafts={ws.messageDrafts}
			pendingThread={ws.pendingMessageThread}
			onConsumePendingThread={ws.clearPendingMessageThread}
			onCenterOnAsset={ws.handleViewOnMap}
			onShowPointOnMap={ws.showOnMap}
		/>
	)
}

export function PublicPhoneJournal() {
	const ws = usePublicOperationWorkspace()
	function showOnMap(target: JournalMapTarget) {
		if (target.kind === 'asset') ws.handleViewOnMap(target.id)
		else ws.locatePoiOrZone(target.kind, target.id)
		ws.setActiveTab(target.kind === 'asset' ? 'equipes' : 'poi')
	}
	return (
		<PhoneJournalPanel operationId={ws.operationId} canManage={false} onShowOnMap={showOnMap} />
	)
}
