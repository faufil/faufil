// The App Coordination side of apps/api's `/api/operation-export`.
// The page asks `/check` first, so a refusal shows in the dialog, then hands
// the URL to the browser: the zip goes straight to the downloads, never through the
// page's memory.
import type { OperationExportData } from '@faufil/domain'

import { API_URL } from './runtime-config'

export type OperationExportRefusal = 'FORBIDDEN' | 'TOO_MANY_EXPORTS' | 'FAILED'

function exportQueryString(data: OperationExportData[], names: boolean): string {
	const params = new URLSearchParams({ data: data.join(',') })
	if (names) params.set('names', '1')
	return params.toString()
}

export function operationExportUrl(
	operationId: string,
	data: OperationExportData[],
	names: boolean,
): string {
	return `${exportBase(operationId)}?${exportQueryString(data, names)}`
}

function exportBase(operationId: string): string {
	return `${API_URL}/api/operation-export/${operationId}`
}

// `null` when the download can start.
export async function checkOperationExport(
	operationId: string,
	data: OperationExportData[],
	names: boolean,
): Promise<OperationExportRefusal | null> {
	let response: Response
	try {
		response = await fetch(`${exportBase(operationId)}/check?${exportQueryString(data, names)}`, {
			credentials: 'include',
		})
	} catch {
		return 'FAILED'
	}
	if (response.ok) return null
	if (response.status === 403) return 'FORBIDDEN'
	if (response.status === 429) return 'TOO_MANY_EXPORTS'
	return 'FAILED'
}

// The browser downloads the attachment and stays on the page. Accepted gap: if the last
// export place is taken, or the session ends, between `/check` and this click, the
// browser shows the route's JSON refusal instead of a download.
export function startBrowserDownload(url: string): void {
	const link = document.createElement('a')
	link.href = url
	link.download = ''
	link.rel = 'noopener'
	document.body.append(link)
	link.click()
	link.remove()
}
