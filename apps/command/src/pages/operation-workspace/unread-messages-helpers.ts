// Pure presentation of the unread-messages total shown on the Messages tab.

const BADGE_CAP = 99

// "99+" beyond 99; nothing at zero (the badge is simply not rendered).
export function formatUnreadBadge(count: number): string | null {
	if (count <= 0) return null
	return count > BADGE_CAP ? `${BADGE_CAP}+` : String(count)
}

// Browser tab title: "(3) Lyon gourmand", back to the base title at zero.
export function unreadDocumentTitle(count: number, baseTitle: string): string {
	const badge = formatUnreadBadge(count)
	return badge ? `(${badge}) ${baseTitle}` : baseTitle
}
