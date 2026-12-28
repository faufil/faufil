import { type AuthRefusal, authErrorKey, thrownAsTransportFailure } from '@faufil/domain'

// A Better Auth refusal shown in the language of the app, never its raw English
// `error.message`. `fallback` is the form's own general message.
export function authErrorText(
	error: AuthRefusal,
	t: (key: string) => string,
	fallback: string,
): string {
	return t(authErrorKey(error, { fallback, unreachable: 'auth.serverNoAnswer' }))
}

// The auth client resolves `{ data, error }` for every answer it got, and rejects when
// nothing answered: turned into the same `{ error }` so the form can say so.
export function settleAuthCall<T>(call: Promise<T>) {
	return call.catch((thrown: unknown) => ({ data: null, error: thrownAsTransportFailure(thrown) }))
}
