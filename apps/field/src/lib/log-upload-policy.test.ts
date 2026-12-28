import {
	MIN_UPLOAD_INTERVAL_MS,
	advanceWatermark,
	decideUpload,
	isForegroundReturn,
	nextRememberedState,
} from './log-upload-policy'

// Every rule here is a trap that would otherwise only surface on a device.
describe('isForegroundReturn', () => {
	it('fires on a genuine return from the background', () => {
		expect(isForegroundReturn('background', 'active')).toBe(true)
	})

	// iOS emits `inactive` for an incoming call, a control-centre swipe or the app
	// switcher. Without this, every one-second interruption would upload.
	it('does not fire when the app merely passed through the iOS interrupted state', () => {
		expect(isForegroundReturn('inactive', 'active')).toBe(false)
	})

	// The app is already `active` on first mount; counting that as a return would upload
	// on every launch, on a device the OS kills often.
	it('does not fire on the first mount, when there is no previous state', () => {
		expect(isForegroundReturn(null, 'active')).toBe(false)
	})

	it('does not fire on leaving the foreground', () => {
		expect(isForegroundReturn('active', 'background')).toBe(false)
		expect(isForegroundReturn('active', 'inactive')).toBe(false)
	})
})

// The sequence that makes the iOS case work end to end: active → inactive → active must
// leave no trace, so a later background → active still reads as a real return.
describe('nextRememberedState', () => {
	it('does not record the interrupted state, so it cannot erase the background before it', () => {
		let remembered: ReturnType<typeof nextRememberedState> = 'background'
		remembered = nextRememberedState(remembered, 'inactive')

		expect(remembered).toBe('background')
		// …and the `active` that follows the interruption is therefore still a return.
		expect(isForegroundReturn(remembered, 'active')).toBe(true)
	})

	it('records real states', () => {
		expect(nextRememberedState('active', 'background')).toBe('background')
		expect(nextRememberedState('background', 'active')).toBe('active')
	})

	// A call taken while the app is in the foreground: active → inactive → active. The
	// remembered state stays `active`, so nothing uploads.
	it('keeps a foreground interruption from reading as a return', () => {
		const remembered = nextRememberedState('active', 'inactive')

		expect(isForegroundReturn(remembered, 'active')).toBe(false)
	})
})

describe('decideUpload', () => {
	const base = {
		isAuthenticated: true,
		lastUploadedSeq: 0,
		lastUploadAt: null,
		latestSeq: 10,
		now: 1_000_000,
	}

	it('uploads everything since the last successful upload', () => {
		expect(decideUpload(base)).toEqual({ kind: 'upload', fromSeq: 1, toSeq: 10 })
	})

	// Not a sliding time window: that would re-send the same entries for ever and make two
	// uploads overlap.
	it('starts just past the watermark, so two uploads never overlap', () => {
		expect(decideUpload({ ...base, lastUploadedSeq: 6 })).toEqual({
			kind: 'upload',
			fromSeq: 7,
			toSeq: 10,
		})
	})

	it('sends nothing when no entry was written since the last upload', () => {
		expect(decideUpload({ ...base, lastUploadedSeq: 10 })).toEqual({ kind: 'nothing-new' })
		expect(decideUpload({ ...base, lastUploadedSeq: 12 })).toEqual({ kind: 'nothing-new' })
	})

	describe('the one-per-minute limit', () => {
		it('refuses a second upload inside the minute', () => {
			expect(
				decideUpload({ ...base, lastUploadAt: base.now - (MIN_UPLOAD_INTERVAL_MS - 1) }),
			).toEqual({ kind: 'too-soon' })
		})

		it('allows one exactly at the minute', () => {
			expect(
				decideUpload({ ...base, lastUploadAt: base.now - MIN_UPLOAD_INTERVAL_MS }),
			).toMatchObject({ kind: 'upload' })
		})

		// The limit is carried by a persisted watermark, not an in-memory counter: the JS
		// process can be killed and relaunched at any moment, and a counter in memory would
		// not survive the very thing it is meant to measure. Passing a restored timestamp
		// here is what that survival looks like from this layer.
		it('still holds when the timestamp comes back from storage after a restart', () => {
			expect(
				decideUpload({ ...base, lastUploadAt: base.now - 30_000, lastUploadedSeq: 3 }),
			).toEqual({ kind: 'too-soon' })
		})
	})

	// An upload is what attaches a trace to someone; there is nobody to attach it to.
	it('uploads nothing for a signed-out user', () => {
		expect(decideUpload({ ...base, isAuthenticated: false })).toEqual({
			kind: 'not-authenticated',
		})
	})

	// Checked before the rate limit so a signed-out app reports the real reason rather
	// than "too soon".
	it('reports not-authenticated even inside the rate-limit window', () => {
		expect(decideUpload({ ...base, isAuthenticated: false, lastUploadAt: base.now - 1 })).toEqual({
			kind: 'not-authenticated',
		})
	})
})

describe('advanceWatermark', () => {
	it('moves the watermark and stamps the time on success', () => {
		expect(
			advanceWatermark({ lastUploadedSeq: 3, lastUploadAt: null }, { toSeq: 10, at: 500 }),
		).toEqual({ lastUploadedSeq: 10, lastUploadAt: 500 })
	})

	// A late response from a superseded attempt must not drag the watermark backwards and
	// cause entries already stored to be sent again.
	it('never moves backwards', () => {
		expect(
			advanceWatermark({ lastUploadedSeq: 12, lastUploadAt: 100 }, { toSeq: 8, at: 500 }),
		).toEqual({ lastUploadedSeq: 12, lastUploadAt: 500 })
	})
})
