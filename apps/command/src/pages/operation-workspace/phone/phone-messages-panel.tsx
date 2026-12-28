import { createPortal } from 'react-dom'

import { MessagesProviders } from '../messages-providers'
import { type MessagesPanelProps, useMessagesPanel } from '../use-messages-panel'
import { usePublishVisibleThread } from '../visible-message-thread'
import { PhoneConversation } from './phone-conversation'
import { PhoneThreadList } from './phone-thread-list'
import { type PhoneThreadNav, useAddressThreadNav } from './phone-thread-nav'

// The Messages tab on a phone: the list of fils on the whole screen, and the
// open one over it, in the address (`?fil=`). The back button, on screen or the browser's,
// closes it; the list stays mounted underneath. `onRevealMap` is the desktop's.
export function PhoneMessagesPanel(props: MessagesPanelProps & { onRevealMap?: () => void }) {
	const nav = useAddressThreadNav(props.operationId)
	return <PhoneMessagesView {...props} nav={nav} />
}

export function PhoneMessagesView({
	nav,
	...props
}: MessagesPanelProps & { nav: PhoneThreadNav; onRevealMap?: () => void }) {
	const { operationId, assets, teams, currentUserId, myMessageIdentity, drafts } = props
	const { selected, goToMap } = nav
	usePublishVisibleThread(selected)
	const model = useMessagesPanel(
		{
			...props,
			onCenterOnAsset: (assetId) => {
				goToMap()
				props.onCenterOnAsset(assetId)
			},
			onShowPointOnMap: (...args) => {
				goToMap()
				props.onShowPointOnMap?.(...args)
			},
		},
		// A fil asked from another tab replaces the address that tab pushed: back returns there.
		{ selected, setSelected: (target) => nav.open(target, true), openFirstOnArrival: false },
	)

	return (
		<MessagesProviders operationId={operationId} assets={assets} locations={model.locationActions}>
			<PhoneThreadList
				threads={model.threads}
				onOpen={(target) => nav.open(target, false)}
				drafts={drafts.drafts}
				query={model.threadQuery}
				onQueryChange={model.setThreadQuery}
				currentUserId={currentUserId}
				positionByAssetId={model.positionByAssetId}
				inert={!!selected}
			/>
			{selected
				? createPortal(
						<PhoneConversation
							target={selected}
							model={model}
							teams={teams}
							assets={assets}
							currentUserId={currentUserId}
							myMessageIdentity={myMessageIdentity}
							onBack={nav.back}
						/>,
						document.body,
					)
				: null}
		</MessagesProviders>
	)
}
