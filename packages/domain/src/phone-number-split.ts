// A saved E.164 number shown again in the two fields it was typed in (phone-number.ts).
import { CALLING_COUNTRIES } from './phone-number'

const BY_COUNTRY = new Map(CALLING_COUNTRIES.map((entry) => [entry.country, entry.callingCode]))

// The country most people mean by a calling code that several countries share.
const MAIN_COUNTRY: Record<string, string> = {
	'1': 'US',
	'7': 'RU',
	'39': 'IT',
	'44': 'GB',
	'47': 'NO',
	'61': 'AU',
	'212': 'MA',
	'262': 'RE',
	'358': 'FI',
	'590': 'GP',
	'599': 'CW',
}

/**
 * A saved E.164 number as a country and the number written after its calling code, to
 * show it again in the two fields it was typed in. A code shared by several countries (1, 44,
 * 7) keeps `picked` when it has that code, else the first country of the list with it.
 */
export function splitE164(e164: string, picked: string): { country: string; national: string } {
	const digits = e164.replace(/^\+/, '')
	const known = CALLING_COUNTRIES.find((c) => digits.startsWith(c.callingCode))
	if (!known) return { country: picked, national: e164 }
	const national = digits.slice(known.callingCode.length)
	const keepPicked = BY_COUNTRY.get(picked.toUpperCase()) === known.callingCode
	const main = MAIN_COUNTRY[known.callingCode] ?? known.country
	return { country: keepPicked ? picked.toUpperCase() : main, national }
}
