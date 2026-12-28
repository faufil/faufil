import type { AlertCause } from '@faufil/domain'
import {
	BatteryLow,
	Clock,
	type LucideIcon,
	PersonStanding,
	Siren,
	WifiOff,
} from 'lucide-react-native'

const CAUSE_ICONS: Record<AlertCause, LucideIcon> = {
	sos: Siren,
	check_in_missed: Clock,
	signal_lost: WifiOff,
	no_movement: PersonStanding,
	battery_low: BatteryLow,
}

// The icon of an Alerte's cause, on its card, its row and its detail.
export function alertCauseIcon(cause: AlertCause): LucideIcon {
	return CAUSE_ICONS[cause]
}
