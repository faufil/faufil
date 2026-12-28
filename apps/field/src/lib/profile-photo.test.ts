import {
	PhotoNetworkError,
	PhotoRefusedError,
	type ProfilePhotoDeps,
	removeProfilePhoto,
	saveProfilePhoto,
	uploadProfilePhoto,
} from './profile-photo'

const FILE = {
	uri: 'file:///cache/photo.jpg',
	mimeType: 'image/jpeg',
	name: 'photo.jpg',
	size: 1234,
}
const URL = 'https://api.faufil.app/api/uploads/files/0f8c7a52-3b1e-4c1d-9a6f-2d4e5b6c7d8e.webp'

function deps(overrides: Partial<ProfilePhotoDeps> = {}) {
	const calls: string[] = []
	const value: ProfilePhotoDeps = {
		isOnline: async () => true,
		upload: async () => {
			calls.push('upload')
			return URL
		},
		setImage: async (image) => {
			calls.push(`setImage:${image}`)
		},
		refreshSession: async () => {
			calls.push('refresh')
		},
		...overrides,
	}
	return { value, calls }
}

describe('saveProfilePhoto', () => {
	it('uploads, records the address, then reads the session again', async () => {
		const { value, calls } = deps()
		await expect(saveProfilePhoto(value, FILE)).resolves.toEqual({ kind: 'saved' })
		expect(calls).toEqual(['upload', `setImage:${URL}`, 'refresh'])
	})

	it('sends nothing without a network', async () => {
		const { value, calls } = deps({ isOnline: async () => false })
		await expect(saveProfilePhoto(value, FILE)).resolves.toEqual({ kind: 'offline' })
		expect(calls).toEqual([])
	})

	it('reports the network when the upload cannot reach the server, and keeps the old photo', async () => {
		const { value, calls } = deps({
			upload: async () => {
				throw new PhotoNetworkError(new TypeError('Network request failed'))
			},
		})
		await expect(saveProfilePhoto(value, FILE)).resolves.toEqual({ kind: 'offline' })
		expect(calls).toEqual([])
	})

	it('reports a failure when the server refuses the file, and keeps the old photo', async () => {
		const { value, calls } = deps({
			upload: async () => {
				throw new PhotoRefusedError(400)
			},
		})
		await expect(saveProfilePhoto(value, FILE)).resolves.toEqual({ kind: 'failed' })
		expect(calls).toEqual([])
	})

	it('reports a failure, not the network, on any other error', async () => {
		const { value } = deps({
			upload: async () => {
				throw new SyntaxError('Unexpected token < in JSON')
			},
		})
		await expect(saveProfilePhoto(value, FILE)).resolves.toEqual({ kind: 'failed' })
	})

	it('reports a failure when the server refuses the address', async () => {
		const { value, calls } = deps({
			setImage: async () => {
				throw new PhotoRefusedError(400)
			},
		})
		await expect(saveProfilePhoto(value, FILE)).resolves.toEqual({ kind: 'failed' })
		expect(calls).toEqual(['upload'])
	})

	it('counts the photo as saved when only the session re-read fails', async () => {
		const { value } = deps({
			refreshSession: async () => {
				throw new Error('offline')
			},
		})
		await expect(saveProfilePhoto(value, FILE)).resolves.toEqual({ kind: 'saved' })
	})
})

describe('removeProfilePhoto', () => {
	it('records no photo, without uploading anything', async () => {
		const { value, calls } = deps()
		await expect(removeProfilePhoto(value)).resolves.toEqual({ kind: 'saved' })
		expect(calls).toEqual(['setImage:null', 'refresh'])
	})

	it('sends nothing without a network', async () => {
		const { value, calls } = deps({ isOnline: async () => false })
		await expect(removeProfilePhoto(value)).resolves.toEqual({ kind: 'offline' })
		expect(calls).toEqual([])
	})
})

describe('uploadProfilePhoto', () => {
	const target = {
		apiUrl: 'https://api.faufil.app',
		requestOrigin: 'https://faufil.app',
		token: 'tok',
	}

	it('posts the file to /api/uploads with the session token and returns its address', async () => {
		const fetchImpl = jest.fn(
			async () => new Response(JSON.stringify({ url: URL }), { status: 200 }),
		)
		await expect(uploadProfilePhoto(fetchImpl, target, FILE)).resolves.toBe(URL)
		const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
		expect(url).toBe('https://api.faufil.app/api/uploads')
		expect(init.method).toBe('POST')
		expect(init.headers).toEqual({ Origin: 'https://faufil.app', Authorization: 'Bearer tok' })
		expect(init.body).toBeInstanceOf(FormData)
	})

	it('throws PhotoNetworkError when the request gets no answer', async () => {
		const fetchImpl = async () => {
			throw new Error('Request timed out after 60000 ms')
		}
		await expect(uploadProfilePhoto(fetchImpl, target, FILE)).rejects.toBeInstanceOf(
			PhotoNetworkError,
		)
	})

	it('throws PhotoRefusedError on a refusal', async () => {
		const fetchImpl = async () =>
			new Response(JSON.stringify({ error: 'UNSUPPORTED_FILE_TYPE' }), { status: 400 })
		await expect(uploadProfilePhoto(fetchImpl, target, FILE)).rejects.toBeInstanceOf(
			PhotoRefusedError,
		)
	})
})
