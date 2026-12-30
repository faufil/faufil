import type { CrewMember } from './team-roster'

export { othersOnField } from './on-field'

// The crew after the status. A Moyen named after its only crew member (spaces and
// case aside) does not repeat that name.
export function crewLine(assetName: string, crew: readonly CrewMember[]): string {
	const [only] = crew
	if (crew.length === 1 && only && sameName(only.userName, assetName)) return ''
	return crew.map((member) => member.userName).join(', ')
}

function sameName(a: string, b: string): boolean {
	const normalize = (name: string) => name.replace(/\s+/g, '').toLocaleLowerCase()
	return normalize(a) === normalize(b)
}
