import { useEffect } from 'react'

import { logDiagnosticEvent } from '../lib/diagnostic-log'
import { type MotionReport, type MotionState, motion } from '../lib/motion'

// The motion measure runs only while a Sortie en solo runs on this phone,
// and not during a Pause. MainTabs owns it, so a sign-out or a departure (MainTabs unmounts)
// stops it too, and a cold start during a Sortie starts it again as soon as the stored
// Sortie is read. For now it only writes to the diagnostic log: no question, no server.
export function useSoloMotionMeasure(running: boolean): void {
	useEffect(() => {
		if (!running) return
		let stopped = false
		const offState = motion.onStateChange((state) => {
			logDiagnosticEvent('info', `Mouvement : ${describeState(state)}`)
		})
		const offReport = motion.onReport((report) => {
			logDiagnosticEvent('info', describeReport(report))
		})
		void motion.start().then((mode) => {
			if (!stopped) logDiagnosticEvent('info', `Mouvement : mesure démarrée (${mode})`)
		})
		return () => {
			stopped = true
			offState()
			offReport()
			void motion.stop()
			logDiagnosticEvent('info', 'Mouvement : mesure arrêtée')
		}
	}, [running])
}

function describeState(state: MotionState): string {
	if (state.state === 'unavailable') return 'pas de mesure'
	const seconds = Math.round(state.secondsSinceMovement)
	return state.state === 'still' ? `immobile depuis ${seconds} s` : 'en mouvement'
}

// One line a minute, for tuning the threshold on a device: no raw data.
export function describeReport(report: MotionReport): string {
	const since =
		report.secondsSinceMovement === undefined
			? ''
			: `, ${Math.round(report.secondsSinceMovement)} s sans mouvement`
	return (
		`Mouvement : ${report.state}, variation max ${report.maxVariation.toFixed(3)} m/s², ` +
		`${report.samples} mesures${since} (${report.mode})`
	)
}
