import { createContext, useContext } from 'react'
import type { TextProps } from 'react-native'

import { Text } from './Text'

// The compact Sortie en solo card caps the text size of the answers it shows
// (LARGE_BANNER_FONT_CAP). Unset elsewhere: the text grows as the system says.
export const SoloOutingTextCap = createContext<number | undefined>(undefined)

// A Text that stops growing at the cap of the card around it, if it has one.
export function CappedText(props: TextProps) {
	return <Text maxFontSizeMultiplier={useContext(SoloOutingTextCap)} {...props} />
}
