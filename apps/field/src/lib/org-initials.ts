import { getInitials } from './initials'

// `OrgAvatar` used to show `organization.tag` as-is, truncated by
// `numberOfLines={1}` into an ellipsis ("NAVIS" → "NA…") the moment it didn't
// fit its 40px square. `tag` has no length limit, so this isn't rare. A tag
// already short (`RC`) is a deliberate abbreviation and stays untouched — that's
// the behavior `OrgAvatar.test.tsx` already locks in. A longer tag is reduced
// to initials instead of truncated: `getInitials`'s first+last-word rule when
// the tag is composed of more than one word ("Secours Val" → "SV"), or its
// first two characters when it's one long word ("NAVIS" → "NA",
// "SECOURSVAL" → "CR") — `getInitials` alone would give a single letter here,
// which reads as less identifiable than two.
export function getOrgInitials(tag: string): string {
	const trimmed = tag.trim()
	if (trimmed.length <= 2) return trimmed.toUpperCase()
	if (/\s/.test(trimmed)) return getInitials(trimmed)
	return trimmed.slice(0, 2).toUpperCase()
}
