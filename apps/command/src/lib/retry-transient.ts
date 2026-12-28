// Retry a request that failed to *reach* the server, not one that answered.
//
// Two attempts on top of the first, with a short backoff: enough to ride out the
// transient `TypeError: Failed to fetch` seen under load, short enough that a genuinely
// unreachable server still surfaces quickly (worst case ~450ms of waiting) rather than
// leaving the operator staring at a blank shell.
//
// Deliberately retries EVERYTHING that throws rather than sniffing the error type: at
// this layer a thrown error is always a failed call — an authentication *answer* comes
// back as data (`data: null`), never as an exception. The `redirect()` throws in the
// guard are raised by the caller after this returns, so they are never retried.
export async function retryTransient<T>(operation: () => Promise<T>, attempts = 3): Promise<T> {
	let lastError: unknown
	for (let attempt = 0; attempt < attempts; attempt++) {
		try {
			return await operation()
		} catch (error) {
			lastError = error
			if (attempt < attempts - 1) {
				await new Promise((resolve) => setTimeout(resolve, 150 * 2 ** attempt))
			}
		}
	}
	throw lastError
}
