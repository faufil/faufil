import { Zip, ZipDeflate } from 'fflate'

// One piece of a file in the zip. Consecutive pieces with the same `file` form one entry.
export interface ZipPiece {
	file: string
	data: string
}

const EMPTY = new Uint8Array(0)

// The zip is built while it downloads: the next piece is read from the database
// only when the client has taken the bytes already produced (`pull`). A cancelled
// download stops the reads. An error mid-way errors the stream: the central directory
// is never written, so a cut file never opens as if it were whole. `onEnd` runs once,
// whatever the outcome.
export function zipStream(
	pieces: AsyncIterator<ZipPiece>,
	onEnd: () => void,
): ReadableStream<Uint8Array> {
	const encoder = new TextEncoder()
	const ready: Uint8Array[] = []
	let zipError: Error | null = null
	let complete = false
	let ended = false
	let entry: { file: string; deflate: ZipDeflate } | null = null
	const zip = new Zip((error, data, final) => {
		if (error) zipError = error
		else ready.push(data)
		if (final) complete = true
	})
	const end = () => {
		if (ended) return
		ended = true
		onEnd()
	}

	async function produce(): Promise<void> {
		while (ready.length === 0 && !complete && !zipError) {
			const next = await pieces.next()
			if (next.done) {
				entry?.deflate.push(EMPTY, true)
				zip.end()
				continue
			}
			if (entry?.file !== next.value.file) {
				entry?.deflate.push(EMPTY, true)
				entry = { file: next.value.file, deflate: new ZipDeflate(next.value.file, { level: 6 }) }
				zip.add(entry.deflate)
			}
			entry.deflate.push(encoder.encode(next.value.data))
		}
		if (zipError) throw zipError
	}

	return new ReadableStream<Uint8Array>({
		async pull(controller) {
			try {
				await produce()
				for (const chunk of ready.splice(0)) controller.enqueue(chunk)
				if (complete) {
					controller.close()
					end()
				}
			} catch (error) {
				end()
				controller.error(error)
				await pieces.return?.()
			}
		},
		async cancel() {
			end()
			zip.terminate()
			await pieces.return?.()
		},
	})
}
