import type { ComponentProps } from 'react'

import { MessagePlacesContext, useMessagePlaces } from '../hooks/useMessagePlaces'
import { MessagesScreen } from './MessagesScreen'

// The Messages tab with what its place cards and mentions read from the Map's
// queries. Mounted inside the tab so a touch can switch to the Map tab.
export function MessagesTab(props: ComponentProps<typeof MessagesScreen>) {
	const places = useMessagePlaces(props.operationId, props.lastReading)
	return (
		<MessagePlacesContext.Provider value={places}>
			<MessagesScreen {...props} />
		</MessagePlacesContext.Provider>
	)
}
