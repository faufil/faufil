// When the Messages panel folds the map. On a row (everything right of the icon rail)
// too narrow for the thread list, the conversation's floor and the map's floor, the map folds
// behind the panel, as on a phone under 768 px, and the conversation takes the rest.
import type { MessagesPanelProps } from './use-messages-panel'

import {
	MIN_CONVERSATION_WIDTH_PX,
	MIN_MAP_WIDTH_PX,
	THREAD_LIST_WIDTH_PX,
	clampConversationWidthPx,
} from './messages-layout'

// The conversation|map poignée (messages-resizable-divider.tsx, `w-1.5`).
export const DIVIDER_WIDTH_PX = 6
export const THREE_COLUMNS_MIN_WIDTH_PX =
	THREAD_LIST_WIDTH_PX + MIN_CONVERSATION_WIDTH_PX + DIVIDER_WIDTH_PX + MIN_MAP_WIDTH_PX

export type MessagesLayout = { mapFolded: true } | { mapFolded: false; conversationWidthPx: number }

// Otherwise the conversation keeps the operator's width, clamped as before. The width
// stays the operator's own: it comes back when the window widens again.
export function messagesLayout(
	desiredPx: number,
	windowWidthPx: number,
	rowWidthPx: number,
): MessagesLayout {
	if (rowWidthPx < THREE_COLUMNS_MIN_WIDTH_PX) return { mapFolded: true }
	return {
		mapFolded: false,
		conversationWidthPx: clampConversationWidthPx(desiredPx, windowWidthPx),
	}
}

type MapCallbacks = Pick<MessagesPanelProps, 'onCenterOnAsset' | 'onShowPointOnMap'>

// With the map folded, showing something on it first opens a tab where the map shows.
export function withRevealMap<P extends MapCallbacks>(
	props: P,
	reveal: (() => void) | undefined,
): P {
	if (!reveal) return props
	const { onCenterOnAsset, onShowPointOnMap } = props
	return {
		...props,
		onCenterOnAsset: (assetId) => {
			reveal()
			onCenterOnAsset(assetId)
		},
		onShowPointOnMap: onShowPointOnMap
			? (...args) => {
					reveal()
					onShowPointOnMap(...args)
				}
			: undefined,
	}
}
