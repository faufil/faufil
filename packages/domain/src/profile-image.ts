// « Only our own files »: a profile photo (`users.image`) is a file the upload
// route wrote, `<apiBaseUrl>/api/uploads/files/<uuid>.webp`, or nothing. Every phone of an
// Operation loads it, so an outside address would tell its host who is connected.

const UUID_WEBP = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.webp'
const UPLOAD_PATH = '/api/uploads/files/'
const ANY_HOST_UPLOAD = new RegExp(`${UPLOAD_PATH}(${UUID_WEBP})$`)

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function isOwnUploadUrl(value: string, apiBaseUrl: string): boolean {
	return new RegExp(`^${escapeRegExp(apiBaseUrl)}${UPLOAD_PATH}${UUID_WEBP}$`).test(value)
}

// What a response carries: a stored value that breaks the rule is served as null.
export function ownUploadImage(
	value: string | null | undefined,
	apiBaseUrl: string,
): string | null {
	return value && isOwnUploadUrl(value, apiBaseUrl) ? value : null
}

// The file an address names, whatever its host. The disk cleanup keeps every file named this way,
// even under an older API address.
export function uploadFileNameIn(value: string | null | undefined): string | null {
	return value ? (ANY_HOST_UPLOAD.exec(value)?.[1] ?? null) : null
}
