import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

import { THREAD_LIST_WIDTH_PX } from './messages-layout'
import { MessagesResizableDivider } from './messages-resizable-divider'
import type { useResizableConversationWidth } from './use-resizable-conversation-width'

type ResizableWidth = ReturnType<typeof useResizableConversationWidth>

// The desktop Messages columns: thread list, conversation, and the poignée before the
// map. With the map folded, the panel covers the row (`relative` on both hosts, over the
// map's `isolate` box) and the conversation takes the width, without a poignée.
export function MessagesColumns({
	resize,
	threadList,
	dropHandlers,
	children,
}: {
	resize: ResizableWidth
	threadList: ReactNode
	dropHandlers: React.HTMLAttributes<HTMLDivElement>
	children: ReactNode
}) {
	const folded = resize.layout.mapFolded
	return (
		<div
			ref={resize.rootRef}
			className={cn('flex h-full shrink-0', folded && 'absolute inset-0 z-10 bg-background')}
		>
			<div style={{ width: THREAD_LIST_WIDTH_PX }} className="h-full shrink-0 border-r">
				{threadList}
			</div>
			<div
				style={folded ? undefined : { width: resize.conversationWidthPx }}
				className={cn('flex h-full flex-col', folded ? 'min-w-0 flex-1' : 'shrink-0')}
				{...dropHandlers}
			>
				{children}
			</div>
			{!folded && (
				<MessagesResizableDivider
					isDragging={resize.isDragging}
					onPointerDown={resize.handlePointerDown}
					onKeyDown={resize.handleKeyDown}
					onDoubleClick={resize.handleDoubleClick}
				/>
			)}
		</div>
	)
}
