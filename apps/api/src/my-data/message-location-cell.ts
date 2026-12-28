import { type MessageLocation, decimalCoordinates, messageLocationLabel } from '@faufil/domain'

// The place the person joined to a Message, as one cell of
// messages.csv: the name and the coordinates she sent. A Moyen temporaire carries its
// occupant's name, so it is written `temporaryLabel`.
export function messageLocationCell(
	location: MessageLocation | null,
	temporaryLabel: string | null,
): string | null {
	if (!location) return null
	const name = temporaryLabel ?? location.name
	if (location.kind === 'self') return withPoint(messageLocationLabel(location), location)
	if (location.kind !== 'asset') return messageLocationLabel({ ...location, name })
	return withPoint(name ?? '', location)
}

// The label leaves a Moyen's position, and the author's, out of the text; her own export
// gives it: « Ma position (44.12340, 5.43210) ».
function withPoint(name: string, location: MessageLocation): string {
	const point =
		location.lat !== null && location.lon !== null
			? decimalCoordinates(location.lat, location.lon)
			: null
	return point ? `${name} (${point})` : name
}
