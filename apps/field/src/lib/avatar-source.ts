// Where the field app loads a profile photo from. `GET /api/uploads/files/:name`
// asks for a session, so the image request carries the token. The stored address names
// the server as the API saw itself (`apiBaseUrl`), which can differ from the address this
// phone uses (a box on site, a custom server): only the file name is kept, and the address
// is rebuilt on the server this session talks to. Anything else (another path, another
// kind of file) is not loaded at all, so the token never goes anywhere else.

const UPLOADED_FILE = /\/api\/uploads\/files\/([0-9a-f-]+\.webp)$/

export interface AvatarServer {
	apiUrl: string
	requestOrigin: string
}

export interface AvatarImageSource {
	uri: string
	headers: Record<string, string>
}

export function avatarImageSource(
	imageUrl: string | null,
	server: AvatarServer | null,
	token: string | null,
): AvatarImageSource | null {
	if (!imageUrl || !server || !token) return null
	const path = imageUrl.split(/[?#]/)[0]
	const match = UPLOADED_FILE.exec(path)
	if (!match) return null
	return {
		uri: `${server.apiUrl}/api/uploads/files/${match[1]}`,
		headers: { Origin: server.requestOrigin, Authorization: `Bearer ${token}` },
	}
}
