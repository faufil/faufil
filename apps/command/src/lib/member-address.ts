// An Agent's technical address (`agent-<id>@agent.navis.invalid`) is never shown nor
// searched: what a member list may show of someone's address, empty for an Agent.
export function visibleAddress(member: { userEmail: string; isAgent?: boolean }): string {
	return member.isAgent ? '' : member.userEmail
}
