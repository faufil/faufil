import type { KnownTrpcErrorCode } from '@/lib/query-error-handling'

export interface RouteErrorCopy {
	titleKey: string
	bodyKey: string
	// A refused access gets the way out, not a Retry that would be refused again.
	action: 'retry' | 'backToOrganizations'
	showDetail: boolean
}

// A FORBIDDEN used to read "the connection may be down" with the raw
// `FORBIDDEN` under it: wrong, and useless to the person. It now says what
// happened and who can fix it. Every other error keeps the generic copy.
export function resolveRouteErrorCopy(
	code: KnownTrpcErrorCode | undefined,
	onOperation: boolean,
): RouteErrorCopy {
	if (code !== 'FORBIDDEN') {
		return {
			titleKey: 'common.routeErrorTitle',
			bodyKey: 'common.routeErrorBody',
			action: 'retry',
			showDetail: true,
		}
	}
	return onOperation
		? {
				titleKey: 'common.forbiddenOperationTitle',
				bodyKey: 'common.forbiddenOperationBody',
				action: 'backToOrganizations',
				showDetail: false,
			}
		: {
				titleKey: 'common.forbiddenPageTitle',
				bodyKey: 'common.forbiddenPageBody',
				action: 'backToOrganizations',
				showDetail: false,
			}
}
