// The device-QA seam over the real serial connection. The concrete source
// wraps `@meshtastic/js`'s SerialConnection on top of Web Serial: `navigator.serial` opens the
// plugged-in receiver node, `@meshtastic/js` decodes the already-decrypted Position packets
// the node streams, and each is normalized into a `MeshtasticPositionFrame` for the bridge.
// No browser crypto — the node decrypts.
//
// NOTE (device-QA): `@meshtastic/js` + a real receiver node + a Chromium Web Serial grant can
// only be exercised on hardware, so the real source isn't wired here. `openMeshtasticSource`
// returns null when Web Serial is unavailable (e.g. a non-Chromium browser, or until the
// `@meshtastic/js` integration lands), so the caller degrades cleanly. The pure mapping +
// batching core it feeds (`meshtastic-serial.ts`) is fully unit-tested.
import type { MeshtasticPositionFrame, MeshtasticSource } from './meshtastic-serial'

// Web Serial is a Chromium-only, secure-context API. A guard so the UI can hide/disable the
// bridge where it can't run, rather than throwing on connect.
export function isWebSerialAvailable(): boolean {
	return typeof navigator !== 'undefined' && 'serial' in navigator
}

// A no-op source: no frames, no disconnect — used where Web Serial is unavailable or the
// native `@meshtastic/js` integration isn't wired yet, so the bridge starts and stops cleanly.
export function createUnavailableMeshtasticSource(): MeshtasticSource {
	return {
		onPositionFrame(_handler: (frame: MeshtasticPositionFrame) => void) {
			return () => {}
		},
		onDisconnect(_handler: () => void) {
			return () => {}
		},
	}
}

// Open a serial Meshtastic source: prompt for a port, connect via `@meshtastic/js`, and adapt
// its Position events into `MeshtasticPositionFrame`s. Returns null when Web Serial is
// unavailable. The `@meshtastic/js` wiring is the device-QA step — until then this yields the
// unavailable source so the pipeline is exercisable end-to-end in structure.
export async function openMeshtasticSource(): Promise<MeshtasticSource | null> {
	if (!isWebSerialAvailable()) return null
	// device-QA: replace with the real `@meshtastic/js` SerialConnection wiring —
	//   const port = await navigator.serial.requestPort()
	//   const connection = new SerialConnection(); await connection.connect({ port })
	//   connection.events.onMeshPacket → normalize Position → handler(frame)
	// Kept behind the unavailable source for now so no un-QA'd hardware path ships live.
	return createUnavailableMeshtasticSource()
}
