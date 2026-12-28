// Where the login page sends a person back once signed in.

/**
 * `returnTo` is read from the address bar, so anyone can write it. Only a path of
 * this app is kept: it starts with `/`, and not with `//` or `/\`, which a browser
 * reads as another site, and holds no control character, which a browser drops
 * (`/\t/site` reads as `//site`). Anything else gives `/`.
 */
export function safeReturnTo(returnTo: string | undefined): string {
	if (!returnTo?.startsWith('/')) return '/'
	if (returnTo.startsWith('//') || returnTo.startsWith('/\\')) return '/'
	// biome-ignore lint/suspicious/noControlCharactersInRegex: the control characters are what is refused
	if (/[\u0000-\u001f\u007f]/.test(returnTo)) return '/'
	return returnTo
}

type PageLocation = Pick<Location, 'pathname' | 'search' | 'hash'>

/** The page the person is on, path, query and hash, without the site address. */
export function currentReturnTo(location: PageLocation): string {
	return `${location.pathname}${location.search}${location.hash}`
}

type LoginNavigate = (options: { to: '/login'; search: { returnTo: string } }) => Promise<unknown>

/**
 * A session lost mid-route signs out and goes to the login page, which
 * brings the person back to the page they were on. Several queries fail in the
 * same tick when a session expires: they give a single redirect.
 */
export function createLoginRedirect(deps: {
	signOut: () => Promise<unknown>
	navigate: LoginNavigate
	location: () => PageLocation
}): () => Promise<void> {
	let redirecting = false
	return async () => {
		if (redirecting) return
		redirecting = true
		const returnTo = currentReturnTo(deps.location())
		try {
			await deps.signOut().catch(() => undefined)
			await deps.navigate({ to: '/login', search: { returnTo } })
		} finally {
			// A later session loss (a new login, then another expiry) redirects again.
			redirecting = false
		}
	}
}
