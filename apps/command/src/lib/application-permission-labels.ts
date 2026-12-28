import type { ApplicationPermission } from '@faufil/domain'

// How a permission of an Application reads, on the consent page and in the profile.
export const PERMISSION_LABEL_KEYS: Record<ApplicationPermission, string> = {
	'operations:read': 'oauthConsent.permissions.operationsRead',
	'layers:read': 'oauthConsent.permissions.layersRead',
	'layers:write': 'oauthConsent.permissions.layersWrite',
	'positions:read': 'oauthConsent.permissions.positionsRead',
	'places:read': 'oauthConsent.permissions.placesRead',
	'training:write': 'oauthConsent.permissions.trainingWrite',
}
