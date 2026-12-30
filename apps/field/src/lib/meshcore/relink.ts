// Keeps a linked beacon linked until « Retirer »: tries again after a failure, waits while
// Bluetooth is off, and goes at once when Bluetooth comes back on or the app comes back to the
// foreground. Android pauses JavaScript timers in the background, so a wait started there runs
// out when the app is opened again; the attempt right after a drop is a native pending connect.
import { AppState } from 'react-native'
import BleManager, { BleState } from 'react-native-ble-manager'

import { logBeaconError } from './beacon-log'

// Waits after the 1st, 2nd... failed attempt; the last one repeats.
export const RETRY_DELAYS_MS = [2000, 5000, 15_000, 30_000, 60_000]
// Longest wait for an attempt dropped on purpose to settle.
const DROP_TIMEOUT_MS = 5000

export interface Link {
	// Joins the attempt in progress, if any; its failure comes back through failed().
	connect(id: string): Promise<void>
	attempting(): boolean
	// Forgets an attempt that never settled, so the next connect starts a fresh one.
	abandon(): void
	isConnected(): boolean
	onBluetoothOff(off: boolean): void
}

export function createRelinker(link: Link) {
	let wanted: string | null = null
	let failures = 0
	let timer: ReturnType<typeof setTimeout> | null = null
	let bluetoothOn = true
	// Set while a stale attempt is dropped on purpose: its failure is not one.
	let dropping = false

	function clearTimer() {
		if (timer) clearTimeout(timer)
		timer = null
	}

	function relink() {
		if (wanted && bluetoothOn && !link.isConnected())
			void link.connect(wanted).catch(() => undefined)
	}

	function now() {
		clearTimer()
		relink()
	}

	// An attempt from before Bluetooth went off may never settle: drop it, then start a fresh one.
	async function restart() {
		if (wanted && link.attempting()) {
			dropping = true
			let settled = false
			const attempt = link.connect(wanted).catch(() => undefined)
			void attempt.then(() => {
				settled = true
			})
			await BleManager.disconnect(wanted).catch(() => undefined)
			await Promise.race([attempt, new Promise((resolve) => setTimeout(resolve, DROP_TIMEOUT_MS))])
			if (!settled) link.abandon()
			dropping = false
		}
		now()
	}

	function bluetooth(ble: BleState) {
		if ((ble === BleState.Off || ble === BleState.TurningOff) && bluetoothOn) {
			bluetoothOn = false
			clearTimer()
			link.onBluetoothOff(true)
		} else if (ble === BleState.On && !bluetoothOn) {
			bluetoothOn = true
			failures = 0
			link.onBluetoothOff(false)
			void restart()
		}
	}

	return {
		// Bluetooth's state, the foreground and Bluetooth back on: called once, at Bluetooth start.
		listen() {
			BleManager.onDidUpdateState((e) => bluetooth(e.state))
			AppState.addEventListener('change', (next) => {
				if (next === 'active') now()
			})
			void BleManager.checkState()
				.then(bluetooth)
				.catch(() => undefined)
		},
		want(id: string | null) {
			wanted = id
			failures = 0
			clearTimer()
		},
		isWanted: () => wanted !== null,
		// The link is up: the number of attempts it took, when more than one.
		linked(id: string): number | undefined {
			wanted = id
			const attempts = failures > 0 ? failures + 1 : undefined
			failures = 0
			return attempts
		},
		// A pending connect waits for the beacon to be back in range, on both platforms.
		dropped() {
			if (!timer) relink()
		},
		failed(id: string, error: unknown) {
			if (dropping || wanted !== id) return
			// Linked, but reading the beacon failed: nothing to try again.
			if (link.isConnected()) return logBeaconError(error)
			failures += 1
			// Ten failures in a row are one line, and the attempt count once the link is back.
			if (failures === 1) logBeaconError(error)
			if (!bluetoothOn || timer) return
			timer = setTimeout(
				() => {
					timer = null
					relink()
				},
				RETRY_DELAYS_MS[Math.min(failures, RETRY_DELAYS_MS.length) - 1],
			)
		},
	}
}
