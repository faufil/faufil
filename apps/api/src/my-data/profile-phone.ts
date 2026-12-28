import { db, eq, userPhoneNumbers } from '@faufil/db'

// The person's own number and whether she shares it, in profil.json. Null when
// she never gave one.
export async function phoneNumberFields(userId: string) {
	const [row] = await db
		.select({ phoneNumber: userPhoneNumbers.phoneNumber, shared: userPhoneNumbers.shared })
		.from(userPhoneNumbers)
		.where(eq(userPhoneNumbers.userId, userId))
	return { numeroDeTelephone: row?.phoneNumber ?? null, numeroPartage: row?.shared ?? false }
}
