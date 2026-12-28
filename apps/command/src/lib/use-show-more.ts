import { useState } from 'react'

const STEP = 100

// An unpaginated list (Organisations, Invitations) draws its first hundred rows,
// then a hundred more per « Afficher plus », so a large instance stays responsive.
export function useShowMore<Row>(rows: readonly Row[]) {
	const [limit, setLimit] = useState(STEP)
	return {
		visible: rows.slice(0, limit),
		hasMore: rows.length > limit,
		showMore: () => setLimit((current) => current + STEP),
	}
}
