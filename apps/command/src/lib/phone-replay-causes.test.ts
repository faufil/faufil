import { createI18nInstance } from '@faufil/i18n'
import { describe, expect, it } from 'vitest'

import { type Episode, describeEpisode, gapsSummary, listedEpisodes } from './phone-replay-causes'
import { type ReplayMeasureInput, measureTracks } from './phone-replay-measures'

// « À regarder » worded from the measures. Times are UTC.
const i18n = createI18nInstance('fr')
const t = i18n.t.bind(i18n) as (key: string, options?: Record<string, unknown>) => string
const time = new Intl.DateTimeFormat('fr', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })
const at = (hhmm: string) => `2026-12-26T${hhmm}:00.000Z`

function phone(hhmm: string, fields: Partial<ReplayMeasureInput>): ReplayMeasureInput {
	return {
		...{ source: 'phone', capturedAt: at(hhmm), batteryLevel: null, isCharging: null },
		...{ network: null, signal: null, powerSaver: null, appState: null },
		...{ launchId: 'L1', exitReason: null },
		...fields,
	}
}

const minutes = (from: string, count: number, fields: Partial<ReplayMeasureInput>) =>
	Array.from({ length: count }, (_, i) => {
		const date = new Date(Date.parse(at(from)) + i * 60_000)
		return phone(date.toISOString().slice(11, 16), fields)
	})

const describeOne = (episode: Episode, episodes: Episode[], measures: ReplayMeasureInput[]) =>
	describeEpisode(t, time, episode, { episodes, tracks: measureTracks(measures) })

describe('describeEpisode', () => {
	it('says the app was stopped by the phone, and why', () => {
		const gap: Episode = {
			...{ kind: 'gap', from: at('10:53'), to: at('11:02'), seconds: 540 },
			cause: 'appStopped',
		}
		const measures = [
			phone('10:52', { appState: 'background' }),
			phone('11:02', { appState: 'background', launchId: 'L2', exitReason: 'REASON_LOW_MEMORY' }),
		]
		expect(describeOne(gap, [gap], measures)).toEqual({
			title: 'Aucun point pendant 9 min',
			detail: 'App arrêtée par le téléphone, mémoire insuffisante',
		})
	})

	it('leaves the cause out when the measures do not give one', () => {
		const gap: Episode = {
			kind: 'gap',
			from: at('10:00'),
			to: at('10:05'),
			seconds: 300,
			cause: 'unknown',
		}
		expect(describeOne(gap, [gap], []).detail).toBeUndefined()
	})

	it('says where the points kept without network went', () => {
		const noNetwork: Episode = {
			kind: 'noNetwork',
			from: at('09:33'),
			to: at('09:47'),
			seconds: 840,
		}
		const burst: Episode = {
			...{ kind: 'burst', receivedAt: at('09:47'), from: at('09:33'), to: at('09:46') },
			...{ pointCount: 56, maxLagSeconds: 840 },
		}
		expect(describeOne(noNetwork, [noNetwork, burst], [])).toEqual({
			title: 'Pas de réseau pendant 14 min',
			detail: 'Points gardés, envoyés en une fois à 09:47',
		})
		expect(listedEpisodes([burst, noNetwork])).toEqual([noNetwork])
	})

	it('gives the network and the power saver behind a spaced sending', () => {
		const spaced: Episode = {
			...{ kind: 'spacedSending', from: at('11:28'), to: at('11:58') },
			...{ burstCount: 2, medianIntervalSeconds: 900 },
		}
		const measures = minutes('11:28', 30, {
			network: '4g',
			appState: 'background',
			powerSaver: true,
		})
		expect(describeOne(spaced, [spaced], measures)).toEqual({
			title: 'Un envoi toutes les 15 min',
			detail: '4G disponible, économiseur de batterie activé',
		})
		expect(describeOne(spaced, [spaced], []).detail).toBe('2 paquets à la suite')
	})

	it('names the network of a slow sending', () => {
		const slow: Episode = {
			...{ kind: 'slowSending', from: at('10:30'), to: at('10:43') },
			...{ pointCount: 52, maxLagSeconds: 72 },
		}
		const measures = minutes('10:30', 13, { network: '2g' })
		expect(describeOne(slow, [slow], measures).title).toBe('Envoi ralenti en 2G')
	})
})

describe('gapsSummary', () => {
	const gap = (cause: 'appStopped' | 'unknown'): Episode => ({
		...{ kind: 'gap', from: at('10:00'), to: at('10:05'), seconds: 300 },
		cause,
	})

	it('adds the cause when every gap shares a known one', () => {
		expect(gapsSummary(t, [gap('appStopped')])).toBe('1 trou, app arrêtée')
		expect(gapsSummary(t, [gap('appStopped'), gap('unknown')])).toBe('2 trous')
		expect(gapsSummary(t, [])).toBe('0 trou')
	})
})
