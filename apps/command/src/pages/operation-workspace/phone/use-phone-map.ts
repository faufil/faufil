import { useWorkspaceLayout } from './phone-layout'

// Whether the map gets its phone controls, menus and gestures: below 768 px, in an
// Operation's workspace or on a public link.
export function usePhoneMap(): boolean {
	return useWorkspaceLayout() === 'phone'
}
