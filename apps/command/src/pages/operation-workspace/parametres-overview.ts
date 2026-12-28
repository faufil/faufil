// What the settings overview derives from the workspace data, kept pure.

// The field permissions of an Operation, shared by the Réglages toggles and the
// overview's "N actions sur 5".
export const FIELD_PERMISSIONS = [
	'selfServiceAssetChangeEnabled',
	'fieldRepliesEnabled',
	'fieldPoiCreationEnabled',
	'fieldPoiSelfAssignmentEnabled',
	'fieldTourReorderEnabled',
	'tourAutoAdvanceEnabled',
] as const

export type FieldPermission = (typeof FIELD_PERMISSIONS)[number]

// A public link's service account is a member row, never a person.
export function participantsOf<T extends { isPublicLinkService: boolean }>(members: T[]): T[] {
	return members.filter((member) => !member.isPublicLinkService)
}
