// An equipage's overlapping photos: three at most, then « +N » for the rest.
export const CREW_STACK_MAX = 3

export interface CrewPerson {
	userId: string
	userName: string
	userImage: string | null
}

export function crewStack<T>(crew: readonly T[]): { shown: T[]; hiddenCount: number } {
	const shown = crew.slice(0, CREW_STACK_MAX)
	return { shown, hiddenCount: crew.length - shown.length }
}
