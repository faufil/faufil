// The App Coordination side of apps/api's `/api/my-data` (right of access, RGPD
// art. 15). Same two steps as the Operation export: `/check` first, so a refusal
// shows on the page, then the browser downloads the zip itself.
import { API_URL } from './runtime-config'

export type MyDataRefusal = 'TOO_MANY_EXPORTS' | 'FAILED'

export const MY_DATA_URL = `${API_URL}/api/my-data`

// `null` when the download can start.
export async function checkMyData(): Promise<MyDataRefusal | null> {
	let response: Response
	try {
		response = await fetch(`${MY_DATA_URL}/check`, { credentials: 'include' })
	} catch {
		return 'FAILED'
	}
	if (response.ok) return null
	if (response.status === 429) return 'TOO_MANY_EXPORTS'
	return 'FAILED'
}
