import type { ComponentProps } from 'react'

import type { OperationTabTarget } from './operation-tab-link'

// Tests only: `OperationTabLink` without a router, its address spelled out so a view
// test can check where a link points (`?at=` alone of the search). The real link is covered
// by operation-tab-link.test.tsx. `vi.mock('…/operation-tab-link', () => import('…-fake'))`.
export function OperationTabLink({
	operationId,
	tab,
	searchPatch,
	...anchor
}: OperationTabTarget & Omit<ComponentProps<'a'>, 'href'>) {
	const at = searchPatch?.at === undefined ? '' : `?at=${searchPatch.at}`
	return <a {...anchor} href={`/operations/${operationId}/${tab}${at}`} />
}
