import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
	BACKGROUND_REPORT_INTERVAL_MS,
	type BackgroundFailure,
	reportBackgroundFailure,
	runInBackground,
	setBackgroundFailureReporter,
} from './background-task'

describe('background task failures', () => {
	let reports: Array<BackgroundFailure>
	let logSpy: ReturnType<typeof vi.spyOn>

	beforeEach(() => {
		reports = []
		setBackgroundFailureReporter((failure) => reports.push(failure))
		logSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
	})

	afterEach(() => {
		setBackgroundFailureReporter(null)
		logSpy.mockRestore()
		vi.useRealTimers()
	})

	it('runInBackground resolves, logs and reports a rejected task with its label and ids', async () => {
		const error = new Error('boom')
		await expect(
			runInBackground('poi.reverse-geocode', { poiId: 'p1' }, () => Promise.reject(error)),
		).resolves.toBeUndefined()
		expect(reports).toEqual([{ label: 'poi.reverse-geocode', ids: { poiId: 'p1' }, error }])
		expect(logSpy).toHaveBeenCalledTimes(1)
	})

	it('runInBackground also catches a task that throws synchronously', async () => {
		await runInBackground('sync', {}, () => {
			throw new Error('sync boom')
		})
		expect(reports).toHaveLength(1)
	})

	it('a task that succeeds reports nothing', async () => {
		await runInBackground('ok', {}, async () => 42)
		expect(reports).toHaveLength(0)
		expect(logSpy).not.toHaveBeenCalled()
	})

	it('100 failures of one label within a minute give one report and 100 log lines', () => {
		vi.useFakeTimers()
		for (let i = 0; i < 100; i++) {
			reportBackgroundFailure(
				'asset.recompute-position',
				{ assetId: `a${i}` },
				new Error('db down'),
			)
			vi.advanceTimersByTime(100)
		}
		expect(reports).toHaveLength(1)
		expect(reports[0]?.ids).toEqual({ assetId: 'a0' })
		expect(logSpy).toHaveBeenCalledTimes(100)
	})

	it('the same label is reported again once the minute has passed', () => {
		vi.useFakeTimers()
		reportBackgroundFailure('l', {}, new Error('1'))
		vi.advanceTimersByTime(BACKGROUND_REPORT_INTERVAL_MS - 1)
		reportBackgroundFailure('l', {}, new Error('2'))
		vi.advanceTimersByTime(1)
		reportBackgroundFailure('l', {}, new Error('3'))
		expect(reports.map((r) => (r.error as Error).message)).toEqual(['1', '3'])
	})

	it('two labels are counted apart', () => {
		reportBackgroundFailure('a', {}, new Error('x'))
		reportBackgroundFailure('b', {}, new Error('x'))
		expect(reports.map((r) => r.label)).toEqual(['a', 'b'])
	})

	it('a reporter that throws breaks nothing', async () => {
		setBackgroundFailureReporter(() => {
			throw new Error('reporter down')
		})
		expect(() => reportBackgroundFailure('l', {}, new Error('x'))).not.toThrow()
		await expect(
			runInBackground('m', {}, () => Promise.reject(new Error('y'))),
		).resolves.toBeUndefined()
	})

	it('without a reporter only the log line is written', () => {
		setBackgroundFailureReporter(null)
		expect(() => reportBackgroundFailure('l', {}, new Error('x'))).not.toThrow()
		expect(logSpy).toHaveBeenCalledTimes(1)
	})
})
