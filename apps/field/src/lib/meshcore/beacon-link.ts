// The phone's Bluetooth link to its one MeshCore beacon: search, link, set it up for the
// Opération, keep it in step when the Opération changes, and take it off.
// Nothing here starts on its own for an account that never linked a beacon: no Bluetooth prompt.
import { PermissionsAndroid, Platform } from 'react-native'
import BleManager, { BleState } from 'react-native-ble-manager'

import {
	type BeaconInfo,
	type BeaconTarget,
	MESHCORE_RX_UUID,
	MESHCORE_SERVICE_UUID,
	MESHCORE_TX_UUID,
	MESHTASTIC_SERVICE_UUID,
	type SetupPlan,
	batteryStep,
	configureBeacon,
	createCompanionClient,
	isBeaconReady,
	planSetup,
	removeOperationChannel,
	restoreBeacon,
} from '@faufil/meshcore'

import { logBeacon, logBeaconError } from './beacon-log'
import {
	dropTrialStorage,
	readSavedSettings,
	readStoredBeacon,
	writeSavedSettings,
	writeStoredBeacon,
} from './beacon-store'
import { createRelinker } from './relink'

// iOS gives the connection back to this key when it relaunches the app for the beacon.
const RESTORE_IDENTIFIER = 'app.faufil.meshcore'
const COMMAND_TIMEOUT_MS = 5000
const SCAN_SECONDS = 10

export type Readiness = 'ready' | 'unsupported' | 'off' | 'denied' | 'locationMissing'

export interface FoundBeacon {
	id: string
	name: string
	// 'other': another firmware (Meshtastic), to replace with MeshCore.
	kind: 'meshcore' | 'other'
	rssi: number
}

export interface LinkState {
	scanning: boolean
	// The closest first.
	found: FoundBeacon[]
	// A beacon is chosen, linked now or not.
	linked: boolean
	connected: boolean
	bluetoothOff: boolean
	busy: boolean
	// Read while connected.
	info: BeaconInfo | null
	// From the last reading, kept while the beacon is out of reach.
	name: string | null
	checkedAt: number | null
	batteryPercent: number | null
	// Its settings match the Opération's (null: no Opération channel known).
	ready: boolean | null
	tooOld: boolean
	disconnectedAt: number | null
	// Faufil set it up once: it follows the Opération without asking again.
	configured: boolean
}

const INITIAL: LinkState = {
	scanning: false,
	found: [],
	linked: false,
	connected: false,
	bluetoothOff: false,
	busy: false,
	info: null,
	name: null,
	checkedAt: null,
	batteryPercent: null,
	ready: null,
	tooOld: false,
	disconnectedAt: null,
	configured: false,
}

let state: LinkState = INITIAL
const listeners = new Set<(s: LinkState) => void>()
let started: Promise<void> | null = null
let peripheralId: string | null = null
let connecting: Promise<void> | null = null
// What the Opération wants. Undefined: not known yet, so nothing is changed on the beacon.
let target: BeaconTarget | null | undefined

function set(patch: Partial<LinkState>) {
	state = { ...state, ...patch }
	for (const l of listeners) l(state)
}

export function subscribeLink(listener: (s: LinkState) => void): () => void {
	listeners.add(listener)
	listener(state)
	return () => listeners.delete(listener)
}

export function getLinkState(): LinkState {
	return state
}

function addFound(p: {
	id: string
	name?: string
	rssi: number
	advertising: { localName?: string; serviceUUIDs?: string[] }
}) {
	const services = (p.advertising.serviceUUIDs ?? []).map((u) => u.toUpperCase())
	const kind = services.includes(MESHTASTIC_SERVICE_UUID) ? 'other' : 'meshcore'
	const beacon = {
		id: p.id,
		name: p.name ?? p.advertising.localName ?? '?',
		kind,
		rssi: p.rssi,
	} as const
	const others = state.found.filter((f) => f.id !== p.id)
	set({ found: [...others, beacon].sort((a, b) => b.rssi - a.rssi) })
}

function dropped(peripheral: string, status?: number) {
	if (peripheral !== peripheralId) return
	// A failed attempt also ends here: only a link that was up counts as a drop.
	const wasUp = state.connected
	if (wasUp) set({ connected: false, disconnectedAt: Date.now() })
	relinker.dropped()
	if (!wasUp) return
	logBeacon(`disconnected${status === undefined ? '' : ` ${status}`}`)
	void writeStoredBeacon({ disconnectedAt: state.disconnectedAt })
}

function start(): Promise<void> {
	started ??= BleManager.start({ showAlert: false, restoreIdentifierKey: RESTORE_IDENTIFIER }).then(
		() => {
			BleManager.onDiscoverPeripheral(addFound)
			BleManager.onStopScan(() => set({ scanning: false }))
			BleManager.onDisconnectPeripheral((e) => dropped(e.peripheral, e.status))
			relinker.listen()
			BleManager.onDidUpdateValueForCharacteristic((e) => {
				if (e.peripheral === peripheralId) client.receive(Uint8Array.from(e.value))
			})
		},
	)
	return started
}

async function androidPermissions(): Promise<Readiness | null> {
	if (Platform.OS !== 'android') return null
	if (Platform.Version >= 31) {
		const result = await PermissionsAndroid.requestMultiple([
			PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
			PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
		])
		const granted = Object.values(result).every((r) => r === PermissionsAndroid.RESULTS.GRANTED)
		return granted ? null : 'denied'
	}
	// Android 7 to 11 scan through the location permission, already asked by the app.
	const location = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
	return (await PermissionsAndroid.check(location)) ? null : 'locationMissing'
}

// Bluetooth permissions are asked here, from « Relier une balise », never before.
export async function checkReadiness(): Promise<Readiness> {
	const refused = await androidPermissions()
	if (refused) return refused
	await start()
	const ble = await BleManager.checkState()
	if (ble === BleState.Unsupported) return 'unsupported'
	if (ble === BleState.Unauthorized) return 'denied'
	if (ble === BleState.Off || ble === BleState.TurningOff) return 'off'
	return 'ready'
}

export async function scan() {
	set({ found: [], scanning: true })
	await BleManager.scan({
		serviceUUIDs: [MESHCORE_SERVICE_UUID, MESHTASTIC_SERVICE_UUID],
		seconds: SCAN_SECONDS,
	})
}

export function stopScan(): Promise<void> {
	return BleManager.stopScan().catch(() => undefined)
}

async function write(bytes: Uint8Array) {
	if (!peripheralId) throw new Error('no beacon')
	await BleManager.write(
		peripheralId,
		MESHCORE_SERVICE_UUID,
		MESHCORE_RX_UUID,
		Array.from(bytes),
		bytes.length,
	)
}

const client = createCompanionClient(
	{ send: write },
	{
		timeoutMs: COMMAND_TIMEOUT_MS,
		onTruncated: (code) => logBeacon(`truncated frame ${code}`),
	},
)

// The Android switch that turns Bluetooth on, for the « Bluetooth coupé » hint.
export function enableBluetooth(): Promise<void> {
	return BleManager.enableBluetooth().catch(() => undefined)
}

// A tap on « Relier » during an automatic reconnect joins it rather than starting a second one.
export function connect(id: string): Promise<void> {
	if (connecting) return connecting
	const attempt: Promise<void> = openLink(id)
		.catch((error: unknown) => {
			relinker.failed(id, error)
			throw error
		})
		.finally(() => {
			if (connecting === attempt) connecting = null
		})
	connecting = attempt
	return attempt
}

const relinker = createRelinker({
	connect,
	attempting: () => connecting !== null,
	abandon: () => {
		connecting = null
	},
	isConnected: () => state.connected,
	onBluetoothOff(off) {
		set(off ? { connected: false, bluetoothOff: true } : { bluetoothOff: false })
		if (relinker.isWanted()) logBeacon(off ? 'bluetooth off' : 'bluetooth on')
	},
})

async function openLink(id: string) {
	await start()
	peripheralId = id
	// The phone asks for the beacon's code (123456 at first) when the link needs it.
	await BleManager.connect(id, { autoconnect: Platform.OS === 'android' })
	try {
		await BleManager.retrieveServices(id, [MESHCORE_SERVICE_UUID])
		if (Platform.OS === 'android') await BleManager.requestMTU(id, 185).catch(logBeaconError)
		await BleManager.startNotification(id, MESHCORE_SERVICE_UUID, MESHCORE_TX_UUID)
	} catch (error) {
		// Half a link (connected, no notifications) would block the next attempt: close it first.
		await BleManager.disconnect(id).catch(() => undefined)
		throw error
	}
	// The beacon was forgotten while the link was opening (a local wipe): close it, keep nothing.
	if (peripheralId !== id) {
		await BleManager.disconnect(id).catch(() => undefined)
		return
	}
	const configured = (await readSavedSettings(id)) !== undefined
	await writeStoredBeacon({ beaconId: id, disconnectedAt: null })
	set({ connected: true, linked: true, disconnectedAt: null, configured })
	const attempts = relinker.linked(id)
	logBeacon(`connected${attempts ? ` after ${attempts} attempts` : ''}`)
	await refresh()
	await follow()
	void client.drainMessages()
}

function readiness(info: BeaconInfo): Pick<LinkState, 'ready' | 'tooOld'> {
	if (!target) return { ready: null, tooOld: false }
	if (planSetup(info, target).kind === 'tooOld') return { ready: false, tooOld: true }
	return { ready: isBeaconReady(info, target), tooOld: false }
}

// Reads the beacon again: its settings, channels and battery.
export async function refresh() {
	set({ busy: true })
	try {
		const info = await client.readInfo('faufil')
		const checkedAt = Date.now()
		const batteryPercent = batteryStep(info.millivolts)
		const name = info.model || info.name
		const check = readiness(info)
		set({ info, checkedAt, batteryPercent, name, ...check })
		await writeStoredBeacon({ name, checkedAt, batteryPercent, ready: check.ready ?? undefined })
	} finally {
		set({ busy: false })
	}
}

// The battery moves slowly: read again now and then while linked (useBeaconSync). Only a new
// step of 10 % is kept and reported.
export async function readBattery(): Promise<void> {
	if (!state.connected) return
	const batteryPercent = batteryStep(await client.readMillivolts().catch(() => null))
	if (batteryPercent === null || batteryPercent === state.batteryPercent) return
	set({ batteryPercent })
	await writeStoredBeacon({ batteryPercent })
}

// Brings a beacon Faufil already set up in step with the Opération, without asking: a new
// channel or network is written, a closed or left Opération takes its channel off.
async function follow() {
	const info = state.info
	if (!info || !state.connected || !state.configured || target === undefined) return
	try {
		if (target === null) {
			if (await removeOperationChannel(client, info)) await refresh()
			return
		}
		const plan = planSetup(info, target, await readSavedSettings(peripheralId))
		if (plan.kind !== 'ready' || plan.changes.length === 0) return
		await configureBeacon(client, info, plan)
		logBeacon(`updated ${plan.changes.map((c) => c.setting).join(',')}`)
		await refresh()
	} catch (error) {
		logBeaconError(error)
	}
}

// Called with each new mission context. Undefined: not known yet.
export function setBeaconTarget(next: BeaconTarget | null | undefined) {
	target = next
	if (state.info) set(readiness(state.info))
	void follow()
}

// What setting the beacon up would change, null before it is read.
export async function planBeaconSetup(): Promise<SetupPlan | null> {
	if (!state.info || !target) return null
	return planSetup(state.info, target, await readSavedSettings(peripheralId))
}

// After the person confirmed. The settings from before are kept first, so « Retirer » can put
// them back even if a write fails halfway.
export async function applyBeaconSetup(plan: Extract<SetupPlan, { kind: 'ready' }>) {
	const info = state.info
	if (!info || !peripheralId) throw new Error('no beacon')
	await writeSavedSettings(peripheralId, plan.saved)
	set({ configured: true })
	await configureBeacon(client, info, plan)
	logBeacon('configured')
	await refresh()
}

// Resumes a beacon linked earlier: called at startup, so iOS can hand the connection back.
export async function resumeLinkedBeacon() {
	void dropTrialStorage()
	const stored = await readStoredBeacon()
	if (!stored.beaconId) return
	relinker.want(stored.beaconId)
	set({
		linked: true,
		name: stored.name ?? null,
		checkedAt: stored.checkedAt ?? null,
		batteryPercent: stored.batteryPercent ?? null,
		ready: stored.ready ?? null,
		disconnectedAt: stored.disconnectedAt ?? null,
		configured: stored.saved?.[stored.beaconId] !== undefined,
	})
	peripheralId = stored.beaconId
	// connect logs the failure and tries again.
	await connect(stored.beaconId).catch(() => undefined)
}

// Links the beacon chosen in the list, and keeps it linked until « Retirer ».
export async function linkBeacon(id: string) {
	relinker.want(id)
	await connect(id)
}

async function forget() {
	relinker.want(null)
	const id = peripheralId
	peripheralId = null
	await writeStoredBeacon({
		beaconId: undefined,
		name: undefined,
		checkedAt: undefined,
		batteryPercent: undefined,
		ready: undefined,
		disconnectedAt: undefined,
	})
	set({ ...INITIAL, bluetoothOff: state.bluetoothOff })
	if (id) await BleManager.disconnect(id).catch(() => undefined)
}

// After a local wipe (sign-out, revoked session): the stored beacon is already gone, so only the
// link in memory is dropped. The next account starts with no beacon and links its own, with
// confirmation, rather than inheriting one that follows its Opération silently.
export async function resetBeaconLink() {
	relinker.want(null)
	connecting = null
	target = undefined
	const id = peripheralId
	peripheralId = null
	set({ ...INITIAL, bluetoothOff: state.bluetoothOff })
	if (id) await BleManager.disconnect(id).catch(() => undefined)
}

// « Retirer et remettre ses réglages » needs the beacon in reach; « Retirer seulement » does not.
export async function removeBeacon(restore: boolean): Promise<'done' | 'notInRange'> {
	const saved = await readSavedSettings(peripheralId)
	if (restore && saved) {
		if (!state.connected || !state.info || !peripheralId) return 'notInRange'
		await restoreBeacon(client, state.info, saved)
		await writeSavedSettings(peripheralId, undefined)
		logBeacon('restored')
	}
	await forget()
	return 'done'
}

// « Relier » on « Ma balise » while the beacon is out of reach.
export function reconnectBeacon(): Promise<void> {
	return peripheralId ? connect(peripheralId) : Promise.resolve()
}
