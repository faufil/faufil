import { haversineDistanceMeters } from '../geo'
import {
	type MissionContext,
	type MissionNotificationPayload,
	buildMissionNotification,
	shouldRedisplayMissionNotification,
} from './mission-notification'

const AVAILABLE = { label: 'Disponible', code: 'available' as const }

// A POI and a fix ~1.1km apart (0.01° latitude) — comfortably past the 50m
// arrival radius, so progress-math cases are never mistaken for an arrival.
const POI = { lat: 48, lon: 2 }
const FAR_READING = { lat: 48.01, lon: 2 }
const FAR_DISTANCE = haversineDistanceMeters(FAR_READING, POI)

function missionCtx(initialDistanceMeters: number | null): MissionContext {
	return {
		operationName: null,
		assetStatus: AVAILABLE,
		destination: { poiName: 'Cap Vert', initialDistanceMeters, lat: POI.lat, lon: POI.lon },
	}
}

describe('buildMissionNotification', () => {
	describe('status-only (no POI assigned)', () => {
		it('returns the status variant targeting the Me tab, with no destination or bar', () => {
			const view = buildMissionNotification(
				{ operationName: null, assetStatus: AVAILABLE, destination: null },
				FAR_READING,
				null,
			)
			expect(view.variant).toBe('status-only')
			expect(view.status).toEqual(AVAILABLE)
			expect(view.poiName).toBeNull()
			expect(view.distanceMeters).toBeNull()
			expect(view.progressPercent).toBeNull()
			expect(view.arrivedLocally).toBe(false)
			expect(view.target).toBe('Me')
		})

		it("yields the 'none' variant (teardown) when the caller holds no active Assignment", () => {
			const view = buildMissionNotification(
				{ operationName: null, assetStatus: null, destination: null },
				null,
				null,
			)
			expect(view.status).toBeNull()
			expect(view.variant).toBe('none')
		})
	})

	describe('mission (POI assigned)', () => {
		it('targets the Map tab and surfaces the POI name and status', () => {
			const view = buildMissionNotification(missionCtx(FAR_DISTANCE * 2), FAR_READING, null)
			expect(view.variant).toBe('mission')
			expect(view.target).toBe('Map')
			expect(view.poiName).toBe('Cap Vert')
			expect(view.status).toEqual(AVAILABLE)
		})

		it('computes progress as 1 − live/initial (50% at half the initial distance)', () => {
			const view = buildMissionNotification(missionCtx(FAR_DISTANCE * 2), FAR_READING, null)
			expect(view.distanceMeters).toBeCloseTo(FAR_DISTANCE, 3)
			expect(view.progressPercent).toBe(50)
		})

		it('is 0% at the start (live distance equals the initial reference)', () => {
			const view = buildMissionNotification(missionCtx(FAR_DISTANCE), FAR_READING, null)
			expect(view.progressPercent).toBe(0)
		})

		it('clamps to 0% when moving away (live distance exceeds the initial reference)', () => {
			const view = buildMissionNotification(missionCtx(FAR_DISTANCE / 2), FAR_READING, null)
			expect(view.progressPercent).toBe(0)
		})

		it('shows the POI without a bar when no initial reference distance was captured', () => {
			const view = buildMissionNotification(missionCtx(null), FAR_READING, null)
			expect(view.poiName).toBe('Cap Vert')
			expect(view.progressPercent).toBeNull()
			expect(view.arrivedLocally).toBe(false)
		})

		it('shows the POI without a bar when there is no GPS fix yet', () => {
			const view = buildMissionNotification(missionCtx(FAR_DISTANCE * 2), null, null)
			expect(view.distanceMeters).toBeNull()
			expect(view.progressPercent).toBeNull()
			expect(view.arrivedLocally).toBe(false)
		})

		it('flags local arrival and forces 100% when within the arrival radius', () => {
			// Fix sitting on the POI — 0m, well inside ARRIVAL_PROXIMITY_METERS (50m).
			const view = buildMissionNotification(missionCtx(FAR_DISTANCE * 2), POI, null)
			expect(view.arrivedLocally).toBe(true)
			expect(view.progressPercent).toBe(100)
		})

		it('forces 100% on arrival even without an initial reference distance', () => {
			const view = buildMissionNotification(missionCtx(null), POI, null)
			expect(view.arrivedLocally).toBe(true)
			expect(view.progressPercent).toBe(100)
		})
	})

	describe('freshness timestamp', () => {
		it('exposes the last report time in ms for the chronometer', () => {
			const at = new Date('2026-08-03T10:00:00.000Z')
			const view = buildMissionNotification(
				{ operationName: null, assetStatus: AVAILABLE, destination: null },
				null,
				at,
			)
			expect(view.lastReportedAtMs).toBe(at.getTime())
		})

		it('is null when nothing has been reported yet', () => {
			const view = buildMissionNotification(
				{ operationName: null, assetStatus: AVAILABLE, destination: null },
				null,
				null,
			)
			expect(view.lastReportedAtMs).toBeNull()
		})
	})
})

describe('shouldRedisplayMissionNotification', () => {
	const BASE: MissionNotificationPayload = {
		title: 'Disponible',
		body: 'Suivi de position actif',
		progressPercent: null,
		lastReportedAtMs: 1_700_000_000_000,
		target: 'Me',
	}
	const ANDROID = { rendersChronometer: true }
	const IOS = { rendersChronometer: false }

	it('always displays when nothing is on screen yet', () => {
		expect(shouldRedisplayMissionNotification(null, BASE, IOS)).toBe(true)
		expect(shouldRedisplayMissionNotification(null, BASE, ANDROID)).toBe(true)
	})

	it('skips an update whose rendered content is identical', () => {
		expect(shouldRedisplayMissionNotification(BASE, { ...BASE }, IOS)).toBe(false)
		expect(shouldRedisplayMissionNotification(BASE, { ...BASE }, ANDROID)).toBe(false)
	})

	// The heart of the cadence gate: a GPS fix that moves the caller a few metres leaves the
	// formatted distance — and so the whole body — untouched. The payload is compared
	// after formatting precisely so those fixes stop at this gate.
	it('skips a fix that does not change the formatted body', () => {
		const previous = { ...BASE, body: 'En mouvement · 1,2 km · 68 %', progressPercent: 68 }
		expect(shouldRedisplayMissionNotification(previous, { ...previous }, IOS)).toBe(false)
	})

	it('displays once the formatted distance actually moves', () => {
		const previous = { ...BASE, body: 'En mouvement · 1,2 km · 68 %', progressPercent: 68 }
		const next = { ...previous, body: 'En mouvement · 1,1 km · 71 %', progressPercent: 71 }
		expect(shouldRedisplayMissionNotification(previous, next, IOS)).toBe(true)
	})

	it('displays on a status change', () => {
		expect(shouldRedisplayMissionNotification(BASE, { ...BASE, title: 'Indisponible' }, IOS)).toBe(
			true,
		)
	})

	it('displays on a progress change even when the body text is unchanged', () => {
		expect(shouldRedisplayMissionNotification(BASE, { ...BASE, progressPercent: 40 }, IOS)).toBe(
			true,
		)
	})

	it('displays when the tap target moves between Map and Me', () => {
		expect(shouldRedisplayMissionNotification(BASE, { ...BASE, target: 'Map' }, IOS)).toBe(true)
	})

	// The chronometer's base is rendered on Android only (`showChronometer`/`timestamp`
	// sit in the provider's android block), so a new report is worth a push there and
	// is pure noise on iOS.
	it('re-bases the chronometer on Android when the last report moves', () => {
		const next = { ...BASE, lastReportedAtMs: 1_700_000_060_000 }
		expect(shouldRedisplayMissionNotification(BASE, next, ANDROID)).toBe(true)
	})

	it('ignores a moved last-report time on iOS, where it is not rendered', () => {
		const next = { ...BASE, lastReportedAtMs: 1_700_000_060_000 }
		expect(shouldRedisplayMissionNotification(BASE, next, IOS)).toBe(false)
	})
})

// The notification now answers "for which Operation?" and "since when?", not
// just "is my position going out?". Both additions are deliberately re-push-free: an
// absolute clock time stays true on its own, and the Operation name only changes when
// the Operation does.
describe('operation identity', () => {
	it('carries the Operation name through, status-only and mission alike', () => {
		const statusOnly = buildMissionNotification(
			{ operationName: 'Feu de forêt Sud', assetStatus: AVAILABLE, destination: null },
			null,
			null,
		)
		expect(statusOnly.operationName).toBe('Feu de forêt Sud')

		const mission = buildMissionNotification(
			{ ...missionCtx(1000), operationName: 'Feu de forêt Sud' },
			FAR_READING,
			null,
		)
		expect(mission.operationName).toBe('Feu de forêt Sud')
	})

	// An Operation read that failed, or a context persisted before this shipped — the
	// render layer falls back to the old title rather than showing a bare "Faufil ·".
	it('tolerates an unknown Operation name', () => {
		const view = buildMissionNotification(
			{ operationName: null, assetStatus: AVAILABLE, destination: null },
			null,
			null,
		)
		expect(view.operationName).toBeNull()
	})
})

// The invariant this ticket's own acceptance criteria demand
// a test for: a tracking notification is visible iff the device is acquiring positions.
// Superseded the old "reports not transmitting" wording — a Pause now stops acquisition
// outright (décision 1), so the honest render is no notification at all, not a relabelled
// one.
describe('the acquisition invariant while paused', () => {
	it('shows the status normally while the Moyen is in an ordinary status', () => {
		const view = buildMissionNotification(
			{ operationName: 'Op', assetStatus: AVAILABLE, destination: null },
			null,
			null,
		)
		expect(view.variant).toBe('status-only')
	})

	it('tears the notification down while the Moyen is paused, with no destination', () => {
		const view = buildMissionNotification(
			{
				operationName: 'Op',
				assetStatus: { label: 'Indisponible', code: 'unavailable' },
				destination: null,
			},
			null,
			null,
		)
		expect(view.variant).toBe('none')
	})

	// The trap the old wording fell into: a POI still assigned must not keep the
	// notification alive once acquisition itself has stopped.
	it('tears the notification down while paused, even mid-mission with a POI assigned', () => {
		const view = buildMissionNotification(
			{
				operationName: 'Op',
				assetStatus: { label: 'Indisponible', code: 'unavailable' },
				destination: missionCtx(1000).destination,
			},
			FAR_READING,
			null,
		)
		expect(view.variant).toBe('none')
	})

	// `out_of_service` is a different state: it excludes the Moyen from dispatch but
	// does not cut acquisition, so the notification must keep showing.
	it('keeps the notification for out_of_service, which does not cut acquisition', () => {
		const view = buildMissionNotification(
			{
				operationName: 'Op',
				assetStatus: { label: 'Hors service', code: 'out_of_service' },
				destination: null,
			},
			null,
			null,
		)
		expect(view.variant).toBe('status-only')
	})
})
