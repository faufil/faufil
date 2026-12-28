import { useWindowDimensions } from 'react-native'

// From this system text size on, the map's top cards no longer fit beside the
// SOS: the destination leaves the top of the screen for a sheet at the bottom
// (planche 28 of docs/design-refs/1648-carte-terrain, drawn at 200 %).
export const LARGE_TEXT_FONT_SCALE = 1.5

export function useLargeText(): boolean {
	return useWindowDimensions().fontScale >= LARGE_TEXT_FONT_SCALE
}
