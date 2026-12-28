// The two decisions behind the App PC deletion flow, pulled out of the
// component so they can be tested. App PC's unit seam is `lib/*.test.ts` (its README is
// explicit that component rendering is Playwright's job, not JSDOM's), so anything worth
// asserting has to live here rather than in the JSX.

// What arms the destructive button. Case- and whitespace-insensitive on purpose: the
// point of the typed word is deliberateness, not transcription accuracy, and a mobile
// keyboard's autocapitalisation shouldn't be the thing that blocks a legitimate delete.
export function isConfirmationArmed(input: string, expectedWord: string): boolean {
	return input.trim().toUpperCase() === expectedWord.trim().toUpperCase()
}

// The refusal carries the Organizations the caller is the last
// Admin of, shipped in the tRPC error's `data` by the server's error formatter. Reading them
// defensively: an ordinary failure (network, 500) has no such payload and must fall
// through to the generic message rather than render an empty list as if it were a
// last-Admin refusal.
export function extractLastAdminOrganizations(error: unknown): string[] | null {
	const data = (error as { data?: { lastAdminOrganizations?: unknown } } | null | undefined)?.data
	const organizations = data?.lastAdminOrganizations
	if (!Array.isArray(organizations) || organizations.length === 0) return null

	const names = organizations
		.map((organization) => (organization as { name?: unknown }).name)
		.filter((name): name is string => typeof name === 'string' && name.length > 0)

	return names.length > 0 ? names : null
}
