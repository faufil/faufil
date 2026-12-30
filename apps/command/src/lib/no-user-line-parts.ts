import {
	type SecondaryLineInput,
	type SecondaryPart,
	secondaryLineParts,
} from './moyen-secondary-line'

// Line 2 of a Moyen's card, with « Sans utilisateur » when nobody is assigned to it.
export type LinePart = SecondaryPart | { kind: 'noUser' }

// « Sans utilisateur » goes after what leads the line and before « Vu il y a ». A destination
// keeps the line for itself, and « Jamais vu » adds nothing to « Sans utilisateur ».
export function lineParts(input: SecondaryLineInput & { noUser?: boolean }): LinePart[] {
	const parts = secondaryLineParts(input)
	if (!input.noUser || input.destination) return parts
	const kept = parts.filter((part) => !(part.kind === 'lastSeen' && part.since === null))
	const lastSeen = kept.findIndex((part) => part.kind === 'lastSeen')
	const at = lastSeen === -1 ? kept.length : lastSeen
	return [...kept.slice(0, at), { kind: 'noUser' }, ...kept.slice(at)]
}
