import { buildOperationJoinLinkUrl } from '@faufil/domain'

import { API_URL } from '@/lib/runtime-config'

// The address a join link's QR code and "Copier le lien" carry. It names this
// API, so a phone set up for another server joins the Operation here. On
// faufil.app the address stays the short one.
export function joinLinkUrl(joinLinkId: string): string {
	return buildOperationJoinLinkUrl(joinLinkId, API_URL)
}
