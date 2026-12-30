import type { SosView } from './sos-state'

// What the SOS panel says: a head (red until the server confirmed, then green) and one
// row per channel that is set up. Only internet exists so far: SMS and the beacon add their
// row when they ship. « Reçu » comes from the server's answer alone, never from a send.

export type SosPanelHead = 'pending' | 'blocked' | 'received' | 'acknowledged' | 'refused'

export interface SosPanelRow {
	channel: 'internet'
	state: 'sending' | 'down' | 'received'
	via: 'wifi' | 'cellular' | 'offline'
}

export interface SosPanel {
	head: SosPanelHead
	tone: 'danger' | 'success'
	channel: 'wifi' | 'cellular' | 'offline'
	rows: SosPanelRow[]
	receivedAt?: number
	by?: string | null
	attempt?: number // The SOS's try in flight, from 1, while it waits
}

export function sosPanel(view: SosView, internet: SosPanelRow['via']): SosPanel | null {
	const base = { channel: internet }
	switch (view.kind) {
		case 'none':
			return null
		case 'refused':
			return { ...base, head: 'refused', tone: 'danger', rows: [] }
		case 'queued': {
			const down = internet === 'offline'
			const row: SosPanelRow = {
				channel: 'internet',
				state: down ? 'down' : 'sending',
				via: internet,
			}
			const head = down ? 'blocked' : 'pending'
			return { ...base, head, tone: 'danger', rows: [row], attempt: view.attempts || undefined }
		}
		case 'sent':
		case 'acknowledged': {
			const row: SosPanelRow = { channel: 'internet', state: 'received', via: internet }
			const head = view.kind === 'sent' ? 'received' : 'acknowledged'
			const receipt = { receivedAt: view.receivedAt, by: view.by }
			return { ...base, head, tone: 'success', rows: [row], ...receipt }
		}
	}
}
