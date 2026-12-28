// The real HTTP/2 POST to APNs (never in tests). Dependency-free (node:http2):
// `fetch` does not speak HTTP/2, which APNs requires. Reads the answer's `reason` too, which
// tells a dead token (BadDeviceToken) from other 400s.
import type { ApnsResponse } from './apns-transport'

export function apnsReason(body: string): string | undefined {
	try {
		const reason = (JSON.parse(body) as { reason?: unknown }).reason
		return typeof reason === 'string' ? reason : undefined
	} catch {
		return undefined
	}
}

export async function defaultApnsSender(request: {
	url: string
	headers: Record<string, string>
	body: string
}): Promise<ApnsResponse> {
	const http2 = await import('node:http2')
	const url = new URL(request.url)
	return new Promise((resolve, reject) => {
		const client = http2.connect(`${url.protocol}//${url.host}`)
		client.on('error', reject)
		const req = client.request({
			':method': 'POST',
			':path': url.pathname,
			...request.headers,
		})
		let status = 0
		const chunks: string[] = []
		req.on('response', (headers) => {
			status = Number(headers[':status'] ?? 0)
		})
		req.setEncoding('utf8')
		req.on('data', (chunk: string) => chunks.push(chunk))
		req.on('end', () => {
			client.close()
			resolve({ status, reason: apnsReason(chunks.join('')) })
		})
		req.on('error', (error) => {
			client.close()
			reject(error)
		})
		req.write(request.body)
		req.end()
	})
}
