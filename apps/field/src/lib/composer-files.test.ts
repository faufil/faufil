import { acceptedTypeOf, addPickedFiles, extensionOf } from './composer-files'

const MB = 1024 * 1024

function picked(name: string, mimeType: string, size = 500_000) {
	return { uri: `file:///cache/${name}`, mimeType, name, size }
}

describe('composer files', () => {
	it('keeps photos and PDF, refuses anything else with its reason, like the PC', () => {
		const result = addPickedFiles(
			[],
			[
				picked('IMG_0001.jpg', 'image/jpeg'),
				picked('clip.mov', 'video/quicktime'),
				picked('Plan complet.pdf', 'application/pdf', 11 * MB),
				picked('plan.pdf', 'application/pdf', 2 * MB),
			],
		)
		expect(result.files.map((file) => [file.name, file.mimeType])).toEqual([
			['IMG_0001.jpg', 'image/jpeg'],
			['plan.pdf', 'application/pdf'],
		])
		expect(result.refused.map(({ name, reason }) => [name, reason])).toEqual([
			['clip.mov', 'type'],
			['Plan complet.pdf', 'size'],
		])
	})

	it('takes ten files at most, the rest refused as too many', () => {
		const twelve = Array.from({ length: 12 }, (_, i) => picked(`${i}.jpg`, 'image/jpeg'))
		const result = addPickedFiles([], twelve)
		expect(result.files).toHaveLength(10)
		expect(result.refused.map((line) => line.reason)).toEqual(['count', 'count'])
	})

	it('fixes each file id once, before anything is sent', () => {
		const first = addPickedFiles([], [picked('a.jpg', 'image/jpeg')]).files
		const second = addPickedFiles(first, [picked('b.jpg', 'image/jpeg')]).files
		expect(second[0].id).toBe(first[0].id)
		expect(new Set(second.map((file) => file.id)).size).toBe(2)
	})

	it('reads the type from the re-encoded file name, so an iPhone HEIC turned JPEG goes', () => {
		expect(acceptedTypeOf('IMG_0042.jpg', 'image/heic')).toBe('image/jpeg')
		expect(acceptedTypeOf('IMG_0042.heic', 'image/heic')).toBeNull()
		expect(acceptedTypeOf('photo', 'image/png')).toBe('image/png')
		expect(extensionOf('application/pdf')).toBe('pdf')
		expect(extensionOf('image/jpeg')).toBe('jpg')
	})
})
