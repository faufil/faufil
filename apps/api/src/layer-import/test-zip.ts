import { crc32 } from 'node:zlib'

// Test helper: a zip with stored (uncompressed) members, which GDAL and the
// central directory reader both open.
export function storedZip(members: Array<{ name: string; data: Buffer }>, comment = ''): Buffer {
	const locals: Buffer[] = []
	const centrals: Buffer[] = []
	let offset = 0
	for (const { name, data } of members) {
		const nameBytes = Buffer.from(name, 'utf8')
		const crc = crc32(data)
		const local = Buffer.alloc(30)
		local.writeUInt32LE(0x04034b50, 0)
		local.writeUInt16LE(20, 4)
		local.writeUInt32LE(crc, 14)
		local.writeUInt32LE(data.length, 18)
		local.writeUInt32LE(data.length, 22)
		local.writeUInt16LE(nameBytes.length, 26)
		const central = Buffer.alloc(46)
		central.writeUInt32LE(0x02014b50, 0)
		central.writeUInt16LE(20, 4)
		central.writeUInt16LE(20, 6)
		central.writeUInt32LE(crc, 16)
		central.writeUInt32LE(data.length, 20)
		central.writeUInt32LE(data.length, 24)
		central.writeUInt16LE(nameBytes.length, 28)
		central.writeUInt32LE(offset, 42)
		locals.push(local, nameBytes, data)
		centrals.push(central, nameBytes)
		offset += 30 + nameBytes.length + data.length
	}
	const directory = Buffer.concat(centrals)
	const commentBytes = Buffer.from(comment, 'utf8')
	const end = Buffer.alloc(22)
	end.writeUInt32LE(0x06054b50, 0)
	end.writeUInt16LE(members.length, 8)
	end.writeUInt16LE(members.length, 10)
	end.writeUInt32LE(directory.length, 12)
	end.writeUInt32LE(offset, 16)
	end.writeUInt16LE(commentBytes.length, 20)
	return Buffer.concat([...locals, directory, end, commentBytes])
}
