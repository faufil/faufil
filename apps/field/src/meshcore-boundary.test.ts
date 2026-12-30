import { readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

import { listSourceFiles, stripComments } from './test-utils/source-scan'

// The Bluetooth stays in `lib/meshcore/`, and everything about MeshCore
// itself (commands, frames, service UUIDs) stays in `packages/meshcore`. Plain-text scan.
const SRC_ROOT = __dirname
const BLUETOOTH_DIR = `lib${sep}meshcore${sep}`
const FILES = [...listSourceFiles(SRC_ROOT), join(SRC_ROOT, '..', 'index.js')]

// A frame written by hand, a MeshCore command or response name, or the beacon's service UUID.
const MESHCORE_CODE = [
	/(?:Uint8Array\.from|new Uint8Array)\(\[\s*(?:0x)?\d/,
	/\b(?:CMD|RESP_CODE|PUSH_CODE)_[A-Z_]+\b/,
	/6E40000[123]-B5A3/i,
]

function scan(test: (path: string, source: string) => boolean): string[] {
	return FILES.filter((file) =>
		test(relative(SRC_ROOT, file), stripComments(readFileSync(file, 'utf8'))),
	)
		.map((file) => relative(SRC_ROOT, file))
		.sort()
}

it('imports react-native-ble-manager only from lib/meshcore/', () => {
	expect(
		scan(
			(path, source) =>
				!path.startsWith(BLUETOOTH_DIR) && /['"]react-native-ble-manager['"]/.test(source),
		),
	).toEqual([])
})

it('keeps every MeshCore command code in packages/meshcore', () => {
	expect(scan((_path, source) => MESHCORE_CODE.some((re) => re.test(source)))).toEqual([])
})

it('catches what it is meant to catch', () => {
	const sample = 'BleManager.write(id, s, c, Array.from(Uint8Array.from([62, 1, 0xff])), 3)'
	expect(MESHCORE_CODE.some((re) => re.test(sample))).toBe(true)
	expect(MESHCORE_CODE.some((re) => re.test('const CMD_SEND_CHANNEL_DATA = 62'))).toBe(true)
})
