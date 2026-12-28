import {
	Archive,
	BellRing,
	CircleHelp,
	CirclePause,
	Footprints,
	LifeBuoy,
	LocateFixed,
	LogIn,
	type LucideIcon,
	MapPin,
	MessageSquare,
	Pentagon,
	QrCode,
	Route,
	Send,
	Smartphone,
	Target,
	WifiOff,
	Wrench,
} from 'lucide-react-native'

// The icons a help page may name in its `icon` front matter (apps/docs). One
// `'name': Component,` per line: apps/docs/scripts/field-help.mjs reads these keys and fails
// on a page whose icon is not listed, so add the icon here before using it in a page.
export const HELP_ICONS: Record<string, LucideIcon> = {
	archive: Archive,
	'bell-ring': BellRing,
	'circle-pause': CirclePause,
	footprints: Footprints,
	'life-buoy': LifeBuoy,
	'locate-fixed': LocateFixed,
	'log-in': LogIn,
	'map-pin': MapPin,
	'message-square': MessageSquare,
	pentagon: Pentagon,
	'qr-code': QrCode,
	route: Route,
	send: Send,
	'wifi-off': WifiOff,
	wrench: Wrench,
}

/** The icon of each kept section of a feature page (« À quoi ça sert »…). */
export const SECTION_ICONS: Record<string, LucideIcon> = {
	purpose: Target,
	field: Smartphone,
	offline: WifiOff,
	limits: CircleHelp,
}

export function helpIcon(name: string): LucideIcon {
	return HELP_ICONS[name] ?? CircleHelp
}
