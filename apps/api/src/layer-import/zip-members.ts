import { open } from 'node:fs/promises'

// The file names a zip holds, read from its central directory, so a
// zipped GeoPackage is opened as one (GDAL reads a zip as a shapefile folder
// unless told which member to open). Plain zip only: the downloads it reads
// are capped far below the 4 GB where zip64 starts.

const END_OF_DIRECTORY = 0x06054b50
const DIRECTORY_ENTRY = 0x02014b50
// The end record is 22 bytes, followed by a comment of at most 65 535.
const MAX_TAIL = 22 + 65_535

export async function zipMemberNames(path: string): Promise<string[]> {
	const file = await open(path, 'r')
	try {
		const { size } = await file.stat()
		const tailLength = Math.min(size, MAX_TAIL)
		const tail = Buffer.alloc(tailLength)
		await file.read(tail, 0, tailLength, size - tailLength)
		let end = -1
		for (let i = tailLength - 22; i >= 0; i--) {
			if (tail.readUInt32LE(i) === END_OF_DIRECTORY) {
				end = i
				break
			}
		}
		if (end === -1) return []
		const count = tail.readUInt16LE(end + 10)
		const directorySize = tail.readUInt32LE(end + 12)
		const directoryOffset = tail.readUInt32LE(end + 16)
		if (directoryOffset + directorySize > size) return []
		const directory = Buffer.alloc(directorySize)
		await file.read(directory, 0, directorySize, directoryOffset)

		const names: string[] = []
		let at = 0
		for (let n = 0; n < count && at + 46 <= directory.length; n++) {
			if (directory.readUInt32LE(at) !== DIRECTORY_ENTRY) break
			const nameLength = directory.readUInt16LE(at + 28)
			const extraLength = directory.readUInt16LE(at + 30)
			const commentLength = directory.readUInt16LE(at + 32)
			names.push(directory.toString('utf8', at + 46, at + 46 + nameLength))
			at += 46 + nameLength + extraLength + commentLength
		}
		return names
	} finally {
		await file.close()
	}
}

// A member name safe to put in a GDAL path: no parent step, no virtual prefix.
const SAFE_MEMBER = /^[A-Za-z0-9 ._()-]+(\/[A-Za-z0-9 ._()-]+)*\.gpkg$/i

export function geoPackageMemberOf(names: string[]): string | null {
	return names.find((name) => SAFE_MEMBER.test(name) && !name.split('/').includes('..')) ?? null
}
