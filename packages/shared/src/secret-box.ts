import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

import { serverConfig } from '@faufil/domain'

// Secrets kept in the database (a beacon channel's key, later the SMS service's
// credentials), encrypted with AES-256-GCM under `DATA_ENCRYPTION_KEY`. Stored as
// `v1:<iv>:<tag>:<ciphertext>`, base64url. Without the variable the instance has no key,
// and the features that need one are off.

const VERSION = 'v1'

function dataKey(): Buffer | null {
	const value = serverConfig().dataEncryptionKey
	return value ? Buffer.from(value, 'base64') : null
}

export function canStoreSecrets(): boolean {
	return dataKey() !== null
}

export function sealSecret(plain: Uint8Array): string {
	const key = dataKey()
	if (!key) throw new Error('DATA_ENCRYPTION_KEY is not set')
	const iv = randomBytes(12)
	const cipher = createCipheriv('aes-256-gcm', key, iv)
	const sealed = Buffer.concat([cipher.update(plain), cipher.final()])
	const parts = [iv, cipher.getAuthTag(), sealed].map((b) => b.toString('base64url'))
	return [VERSION, ...parts].join(':')
}

// Null when the key is missing, has changed, or the value was altered.
export function openSecret(stored: string): Uint8Array | null {
	const key = dataKey()
	const [version, iv, tag, sealed] = stored.split(':')
	if (!key || version !== VERSION || !iv || !tag || sealed === undefined) return null
	try {
		const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'))
		decipher.setAuthTag(Buffer.from(tag, 'base64url'))
		const plain = Buffer.concat([
			decipher.update(Buffer.from(sealed, 'base64url')),
			decipher.final(),
		])
		return new Uint8Array(plain)
	} catch {
		return null
	}
}
