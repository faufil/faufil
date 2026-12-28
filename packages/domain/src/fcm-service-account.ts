// The Firebase service-account key the managed tier sends FCM messages with, kept in
// `FCM_SERVICE_ACCOUNT_JSON` as the JSON file Google hands out. Only the three fields the FCM
// transport signs with are read; a key missing one is a config error.
import { z } from 'zod'

export interface FcmServiceAccount {
	projectId: string
	clientEmail: string
	// The service account's RSA key (PEM).
	privateKey: string
}

const keyFile = z.object({
	project_id: z.string().min(1),
	client_email: z.string().min(1),
	private_key: z.string().min(1),
})

export const fcmServiceAccountJson = z.string().transform((raw, ctx): FcmServiceAccount => {
	let parsed: unknown
	try {
		parsed = JSON.parse(raw)
	} catch {
		ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'must be JSON' })
		return z.NEVER
	}
	const key = keyFile.safeParse(parsed)
	if (!key.success) {
		ctx.addIssue({
			code: z.ZodIssueCode.custom,
			message: 'must hold project_id, client_email and private_key',
		})
		return z.NEVER
	}
	return {
		projectId: key.data.project_id,
		clientEmail: key.data.client_email,
		privateKey: key.data.private_key,
	}
})
