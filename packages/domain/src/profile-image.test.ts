import { describe, expect, it } from 'vitest'

import { isOwnUploadUrl, ownUploadImage, uploadFileNameIn } from './profile-image'

const API = 'https://api.faufil.app'
const FILE = '0b5e2f3c-1d2e-4f50-8a9b-0c1d2e3f4a5b.webp'

describe('isOwnUploadUrl', () => {
	it('accepts a file served by our upload route', () => {
		expect(isOwnUploadUrl(`${API}/api/uploads/files/${FILE}`, API)).toBe(true)
	})

	it.each([
		['an outside address', 'https://exemple.org/a.png'],
		['another host', `https://autre.example/api/uploads/files/${FILE}`],
		['a host that only starts like ours', `${API}.evil.example/api/uploads/files/${FILE}`],
		['a sub-folder', `${API}/api/uploads/files/message-attachments/${FILE}`],
		['a query string', `${API}/api/uploads/files/${FILE}?x=1`],
		['a name that is not a uuid', `${API}/api/uploads/files/avatar.webp`],
		['another extension', `${API}/api/uploads/files/${FILE.replace('.webp', '.png')}`],
		['an empty string', ''],
	])('refuses %s', (_label, value) => {
		expect(isOwnUploadUrl(value, API)).toBe(false)
	})
})

describe('ownUploadImage', () => {
	it('keeps our own file', () => {
		expect(ownUploadImage(`${API}/api/uploads/files/${FILE}`, API)).toBe(
			`${API}/api/uploads/files/${FILE}`,
		)
	})

	it('turns anything else, or nothing, into null', () => {
		expect(ownUploadImage('https://exemple.org/a.png', API)).toBeNull()
		expect(ownUploadImage(null, API)).toBeNull()
		expect(ownUploadImage(undefined, API)).toBeNull()
	})
})

describe('uploadFileNameIn', () => {
	it('reads the file name whatever the host, so a file is kept when in doubt', () => {
		expect(uploadFileNameIn(`${API}/api/uploads/files/${FILE}`)).toBe(FILE)
		expect(uploadFileNameIn(`http://localhost:3002/api/uploads/files/${FILE}`)).toBe(FILE)
	})

	it('reads nothing from an address that is not an upload', () => {
		expect(uploadFileNameIn('https://exemple.org/a.png')).toBeNull()
		expect(uploadFileNameIn(null)).toBeNull()
	})
})
