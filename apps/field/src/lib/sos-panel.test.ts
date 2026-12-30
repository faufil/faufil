import { sosPanel } from './sos-panel'

describe('sosPanel', () => {
	it('says « pas encore reçu » while internet carries the SOS, with the internet row sending', () => {
		expect(sosPanel({ kind: 'queued' }, 'cellular')).toEqual({
			head: 'pending',
			tone: 'danger',
			channel: 'cellular',
			rows: [{ channel: 'internet', state: 'sending', via: 'cellular' }],
		})
	})

	it('carries the try in flight, so the head can say « essai 3 »', () => {
		expect(sosPanel({ kind: 'queued', attempts: 3 }, 'wifi')?.attempt).toBe(3)
		expect(sosPanel({ kind: 'queued', attempts: 0 }, 'wifi')?.attempt).toBeUndefined()
	})

	it('says « non parti » when no channel can carry it', () => {
		expect(sosPanel({ kind: 'queued' }, 'offline')).toEqual({
			head: 'blocked',
			tone: 'danger',
			channel: 'offline',
			rows: [{ channel: 'internet', state: 'down', via: 'offline' }],
		})
	})

	it('turns green with the time once the server holds it', () => {
		const panel = sosPanel({ kind: 'sent', alertId: 'a', receivedAt: 42 }, 'offline')
		expect(panel).toMatchObject({ head: 'received', tone: 'success', receivedAt: 42 })
		expect(panel?.rows).toEqual([{ channel: 'internet', state: 'received', via: 'offline' }])
	})

	it('names who took it in hand', () => {
		const view = { kind: 'acknowledged', alertId: 'a', by: 'Claire Vernet' } as const
		expect(sosPanel(view, 'wifi')).toMatchObject({
			head: 'acknowledged',
			tone: 'success',
			by: 'Claire Vernet',
		})
	})

	it('keeps the refusal, and shows nothing without a SOS', () => {
		expect(sosPanel({ kind: 'refused', entryId: 'e' }, 'wifi')).toMatchObject({
			head: 'refused',
			tone: 'danger',
			rows: [],
		})
		expect(sosPanel({ kind: 'none' }, 'wifi')).toBeNull()
	})
})
