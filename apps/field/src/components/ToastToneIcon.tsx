import { Check, Clock, type LucideIcon, TriangleAlert } from 'lucide-react-native'

import type { ToastTone } from '../lib/toast-queue'
import { type ThemeColors, useTheme } from '../theme'

// Planche 26: a white card for every message, the tone told by its icon.
const TONE_ICON: Record<ToastTone, { Icon: LucideIcon; color: keyof ThemeColors }> = {
	success: { Icon: Check, color: 'primary' },
	pending: { Icon: Clock, color: 'foreground' },
	warning: { Icon: TriangleAlert, color: 'dangerText' },
}

export function ToastToneIcon({ tone }: { tone: ToastTone }) {
	const { colors } = useTheme()
	const { Icon, color } = TONE_ICON[tone]
	return <Icon size={22} color={colors[color]} />
}
