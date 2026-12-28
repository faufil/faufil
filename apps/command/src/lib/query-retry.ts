import { getTrpcErrorCode } from './query-error-handling'

// React Query's own default: three more tries.
const MAX_QUERY_RETRIES = 3

// UNAUTHORIZED, FORBIDDEN and NOT_FOUND are the server's answer, not a
// passing failure: asking again gives the same answer, and waiting through
// three backoffs made the error show up about seven seconds after its cause.
// Network errors and 500s keep their tries.
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
	if (getTrpcErrorCode(error) !== undefined) return false
	return failureCount < MAX_QUERY_RETRIES
}
