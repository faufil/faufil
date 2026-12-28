import { avatarImageSource } from './avatar-source'

const SERVER = { apiUrl: 'https://api.faufil.app', requestOrigin: 'https://faufil.app' }
const FILE = '0f8c7a52-3b1e-4c1d-9a6f-2d4e5b6c7d8e.webp'

describe('avatarImageSource', () => {
	it('loads an uploaded photo from the chosen server, with the token', () => {
		expect(
			avatarImageSource(`https://api.faufil.app/api/uploads/files/${FILE}`, SERVER, 'tok'),
		).toEqual({
			uri: `https://api.faufil.app/api/uploads/files/${FILE}`,
			headers: { Origin: 'https://faufil.app', Authorization: 'Bearer tok' },
		})
	})

	it('rebuilds the address on the chosen server when the stored one names another host', () => {
		const box = { apiUrl: 'https://192.168.1.20:3002', requestOrigin: 'https://box.local' }
		const source = avatarImageSource(`http://localhost:3002/api/uploads/files/${FILE}`, box, 'tok')
		expect(source?.uri).toBe(`https://192.168.1.20:3002/api/uploads/files/${FILE}`)
	})

	it('ignores a query string or a fragment', () => {
		const source = avatarImageSource(`/api/uploads/files/${FILE}?v=2#x`, SERVER, 'tok')
		expect(source?.uri).toBe(`https://api.faufil.app/api/uploads/files/${FILE}`)
	})

	it.each([
		'https://exemple.org/a.png',
		'https://exemple.org/photo.webp',
		`https://exemple.org/api/uploads/files/${FILE}/../../secret`,
		'https://api.faufil.app/api/uploads/files/../etc.webp',
		`https://api.faufil.app/api/message-attachments/${FILE}`,
	])('loads nothing (initials) for %s', (url) => {
		expect(avatarImageSource(url, SERVER, 'tok')).toBeNull()
	})

	it('loads nothing without a photo, a server or a token', () => {
		const url = `https://api.faufil.app/api/uploads/files/${FILE}`
		expect(avatarImageSource(null, SERVER, 'tok')).toBeNull()
		expect(avatarImageSource(url, null, 'tok')).toBeNull()
		expect(avatarImageSource(url, SERVER, null)).toBeNull()
	})
})
