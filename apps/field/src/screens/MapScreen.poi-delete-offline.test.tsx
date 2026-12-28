import { act } from 'react-test-renderer'

import { __resetLiaisonForTests, recordTransport } from '../lib/liaison-store'
import { MARKER_SOURCE_ID } from '../lib/marker-feature'
import {
	GeoJSONSource,
	mockDeletePoiConfirmSheet,
	mockDeletePoiFn,
	mockPoiDestinationSheet,
	readingFixture,
	renderMapScreen,
} from './MapScreen.test-harness'

afterEach(() => {
	__resetLiaisonForTests()
})

// `poi.delete` used to fire with no offline guard: react-query's default
// `networkMode: 'online'` pauses a mutation fired with no transport rather than
// failing it, so it sat pending until the Liaison came back and then executed
// silently, long after the confirm sheet had been dismissed. Same fix shape as
// ChangeAssetSheet/PendingInvitationsSection's own `runLiaisonGatedAction` use.
describe('MapScreen POI delete offline guard', () => {
	it('refuses to fire poi.delete while the Liaison is lost, and says so', async () => {
		recordTransport(false)
		const { renderer } = await renderMapScreen(readingFixture())

		const source = renderer.root
			.findAllByType(GeoJSONSource)
			.find((el) => el.props.id === MARKER_SOURCE_ID)
		if (!source) throw new Error('No marker source found')
		await act(() => {
			source.props.onPress({
				nativeEvent: { features: [{ properties: { kind: 'poi', poiId: 'poi-1' } }] },
			})
		})
		const destinationProps = mockDeletePoiConfirmSheet.mock.calls.length
		const onDeleteFromDestinationSheet = mockPoiDestinationSheet.mock.calls.at(-1)?.[0] as {
			onDelete: () => void
		}
		await act(() => {
			onDeleteFromDestinationSheet.onDelete()
		})

		const openProps = mockDeletePoiConfirmSheet.mock.calls.at(-1)?.[0] as {
			poi: { name: string } | null
			feedbackKey: string | null
			onConfirm: () => void
		}
		expect(openProps.poi).not.toBeNull()
		expect(openProps.feedbackKey).toBeNull()

		await act(() => {
			openProps.onConfirm?.()
		})

		expect(mockDeletePoiFn).not.toHaveBeenCalled()
		const afterConfirmProps = mockDeletePoiConfirmSheet.mock.calls.at(-1)?.[0] as {
			feedbackKey: string | null
		}
		expect(afterConfirmProps.feedbackKey).toBe('field.poiDelete.offlineCannotDelete')
		expect(mockDeletePoiConfirmSheet.mock.calls.length).toBeGreaterThan(destinationProps)
	})

	it('fires poi.delete normally when the Liaison is established', async () => {
		const { renderer } = await renderMapScreen(readingFixture())

		const source = renderer.root
			.findAllByType(GeoJSONSource)
			.find((el) => el.props.id === MARKER_SOURCE_ID)
		if (!source) throw new Error('No marker source found')
		await act(() => {
			source.props.onPress({
				nativeEvent: { features: [{ properties: { kind: 'poi', poiId: 'poi-1' } }] },
			})
		})
		const onDeleteFromDestinationSheet = mockPoiDestinationSheet.mock.calls.at(-1)?.[0] as {
			onDelete: () => void
		}
		await act(() => {
			onDeleteFromDestinationSheet.onDelete()
		})

		const openProps = mockDeletePoiConfirmSheet.mock.calls.at(-1)?.[0] as {
			onConfirm: () => void
		}
		await act(async () => {
			openProps.onConfirm()
			await Promise.resolve()
		})

		const call = mockDeletePoiFn.mock.calls.at(-1) as Array<unknown> | undefined
		expect(call?.[0]).toEqual({ id: 'poi-1' })
	})

	it('shows a distinct message when the server refuses the deletion', async () => {
		mockDeletePoiFn.mockImplementationOnce(() =>
			Promise.reject({ data: { httpStatus: 403, code: 'FORBIDDEN' } }),
		)
		const { renderer } = await renderMapScreen(readingFixture())

		const source = renderer.root
			.findAllByType(GeoJSONSource)
			.find((el) => el.props.id === MARKER_SOURCE_ID)
		if (!source) throw new Error('No marker source found')
		await act(() => {
			source.props.onPress({
				nativeEvent: { features: [{ properties: { kind: 'poi', poiId: 'poi-1' } }] },
			})
		})
		const onDeleteFromDestinationSheet = mockPoiDestinationSheet.mock.calls.at(-1)?.[0] as {
			onDelete: () => void
		}
		await act(() => {
			onDeleteFromDestinationSheet.onDelete()
		})

		const openProps = mockDeletePoiConfirmSheet.mock.calls.at(-1)?.[0] as {
			onConfirm: () => void
		}
		await act(async () => {
			openProps.onConfirm()
			await Promise.resolve()
			await Promise.resolve()
		})

		const afterConfirmProps = mockDeletePoiConfirmSheet.mock.calls.at(-1)?.[0] as {
			feedbackKey: string | null
		}
		expect(afterConfirmProps.feedbackKey).toBe('field.poiDelete.failed')
	})
})
