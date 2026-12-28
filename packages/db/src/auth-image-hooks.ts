// « Only our own files » — `users.image` takes a file served by `/api/uploads`, or
// null. Checked on every write Better Auth makes to the row (sign-up, `updateUser`, admin paths),
// so no endpoint added later can store an outside address.
import { isOwnUploadUrl, serverConfig } from '@faufil/domain'
import { APIError } from 'better-auth/api'

export const PROFILE_IMAGE_REFUSED = 'PROFILE_IMAGE_NOT_UPLOADED'

function refuseOutsideImage(data: { image?: string | null }): undefined {
	const { image } = data
	if (image === undefined || image === null) return undefined
	if (isOwnUploadUrl(image, serverConfig().apiBaseUrl)) return undefined
	throw new APIError('BAD_REQUEST', {
		code: PROFILE_IMAGE_REFUSED,
		message: 'The image must be a file sent to /api/uploads.',
	})
}

export const imageAuthHooks = {
	user: {
		create: { before: async (user: { image?: string | null }) => refuseOutsideImage(user) },
		update: { before: async (data: { image?: string | null }) => refuseOutsideImage(data) },
	},
}
