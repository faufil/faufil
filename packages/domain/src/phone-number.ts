// (§10): international phone numbers in E.164, from a country picked in a
// list and the number as people write it at home. No dependency: the list of calling codes
// (ITU-T E.164 assignments) is below, country names come from `Intl.DisplayNames`.

// ISO 3166-1 alpha-2 code, then the calling code. NANP countries all use 1 and keep their
// area code in the national number; Kazakhstan shares 7 with Russia.
const CALLING_CODES = `AD376 AE971 AF93 AG1 AI1 AL355 AM374 AO244 AR54 AS1 AT43 AU61 AW297 AX358 AZ994
BA387 BB1 BD880 BE32 BF226 BG359 BH973 BI257 BJ229 BL590 BM1 BN673 BO591 BQ599 BR55 BS1 BT975
BW267 BY375 BZ501 CA1 CC61 CD243 CF236 CG242 CH41 CI225 CK682 CL56 CM237 CN86 CO57 CR506 CU53
CV238 CW599 CX61 CY357 CZ420 DE49 DJ253 DK45 DM1 DO1 DZ213 EC593 EE372 EG20 EH212 ER291 ES34
ET251 FI358 FJ679 FK500 FM691 FO298 FR33 GA241 GB44 GD1 GE995 GF594 GG44 GH233 GI350 GL299 GM220
GN224 GP590 GQ240 GR30 GT502 GU1 GW245 GY592 HK852 HN504 HR385 HT509 HU36 ID62 IE353 IL972 IM44
IN91 IO246 IQ964 IR98 IS354 IT39 JE44 JM1 JO962 JP81 KE254 KG996 KH855 KI686 KM269 KN1 KP850
KR82 KW965 KY1 KZ7 LA856 LB961 LC1 LI423 LK94 LR231 LS266 LT370 LU352 LV371 LY218 MA212 MC377
MD373 ME382 MF590 MG261 MH692 MK389 ML223 MM95 MN976 MO853 MP1 MQ596 MR222 MS1 MT356 MU230 MV960
MW265 MX52 MY60 MZ258 NA264 NC687 NE227 NF672 NG234 NI505 NL31 NO47 NP977 NR674 NU683 NZ64 OM968
PA507 PE51 PF689 PG675 PH63 PK92 PL48 PM508 PR1 PS970 PT351 PW680 PY595 QA974 RE262 RO40 RS381
RU7 RW250 SA966 SB677 SC248 SD249 SE46 SG65 SH290 SI386 SJ47 SK421 SL232 SM378 SN221 SO252 SR597
SS211 ST239 SV503 SX1 SY963 SZ268 TC1 TD235 TG228 TH66 TJ992 TK690 TL670 TM993 TN216 TO676 TR90
TT1 TV688 TW886 TZ255 UA380 UG256 US1 UY598 UZ998 VA39 VC1 VE58 VG1 VI1 VN84 VU678 WF681 WS685
XK383 YE967 YT262 ZA27 ZM260 ZW263`

export interface CallingCountry {
	/** ISO 3166-1 alpha-2. */
	country: string
	/** Without `+`. */
	callingCode: string
}

export const CALLING_COUNTRIES: readonly CallingCountry[] = CALLING_CODES.split(/\s+/).map(
	(entry) => ({
		country: entry.slice(0, 2),
		callingCode: entry.slice(2),
	}),
)

const BY_COUNTRY = new Map(CALLING_COUNTRIES.map((entry) => [entry.country, entry.callingCode]))

// Where a national number may itself start with 0, the 0 stays (Italy and its neighbours,
// Côte d'Ivoire and Benin since their 10-digit plans). Everywhere else a leading 0 is the
// trunk prefix, dialled at home only, and is removed.
const ZERO_IS_PART_OF_NUMBER = new Set(['IT', 'SM', 'VA', 'CI', 'BJ'])

// National significant number lengths where the plan is fixed and well known. Elsewhere only
// the E.164 bounds apply.
const NANP_LENGTH = [10]
const NATIONAL_LENGTHS: Record<string, number[]> = {
	FR: [9],
	BE: [8, 9],
	CH: [9],
	ES: [9],
	PT: [9],
	GB: [9, 10],
	...Object.fromEntries(
		CALLING_COUNTRIES.filter((c) => c.callingCode === '1').map((c) => [c.country, NANP_LENGTH]),
	),
}

export type PhoneNumberError =
	| 'empty'
	| 'invalidCharacters'
	| 'unknownCountry'
	| 'tooShort'
	| 'tooLong'

export type PhoneNumberResult = { ok: true; e164: string } | { ok: false; reason: PhoneNumberError }

const MIN_NATIONAL_DIGITS = 4
const MAX_E164_DIGITS = 15

function digitsOf(input: string): string | null {
	// « +33 (0)6 12 34 56 78 »: the (0) is the trunk prefix, shown but never dialled from abroad.
	const compact = input.replace(/\(\s*0\s*\)/g, '').replace(/[\s.\-()/\u00a0]/g, '')
	return /^\+?\d*$/.test(compact) ? compact : null
}

function checkLength(
	digits: string,
	nationalLength: number,
	allowed: number[] | undefined,
): PhoneNumberResult {
	if (digits.length > MAX_E164_DIGITS) return { ok: false, reason: 'tooLong' }
	if (allowed && !allowed.includes(nationalLength)) {
		return { ok: false, reason: nationalLength < Math.min(...allowed) ? 'tooShort' : 'tooLong' }
	}
	if (nationalLength < MIN_NATIONAL_DIGITS) return { ok: false, reason: 'tooShort' }
	return { ok: true, e164: `+${digits}` }
}

/**
 * The E.164 number (`+33612345678`) of a number written as at home (`06 12 34 56 78`) in
 * `country`. A number that already starts with `+` or `00` is taken as international.
 */
export function toE164(country: string, input: string): PhoneNumberResult {
	const compact = digitsOf(input)
	if (compact === null) return { ok: false, reason: 'invalidCharacters' }
	if (compact.replace('+', '') === '') return { ok: false, reason: 'empty' }
	if (compact.startsWith('+') || compact.startsWith('00')) {
		const digits = compact.replace(/^(\+|00)/, '')
		const known = CALLING_COUNTRIES.find((c) => digits.startsWith(c.callingCode))
		if (!known) return { ok: false, reason: 'unknownCountry' }
		// Calling codes are prefix-free. A shared code (1, 44) shares its numbering plan too.
		const national = digits.length - known.callingCode.length
		return checkLength(digits, national, NATIONAL_LENGTHS[known.country])
	}
	const upper = country.toUpperCase()
	const callingCode = BY_COUNTRY.get(upper)
	if (!callingCode) return { ok: false, reason: 'unknownCountry' }
	const national = ZERO_IS_PART_OF_NUMBER.has(upper) ? compact : compact.replace(/^0/, '')
	return checkLength(callingCode + national, national.length, NATIONAL_LENGTHS[upper])
}

export interface CallingCountryOption extends CallingCountry {
	name: string
}

/** The list to pick a country from, named and sorted in `locale`. */
export function callingCountryOptions(locale: string): CallingCountryOption[] {
	const names = new Intl.DisplayNames([locale], { type: 'region', fallback: 'code' })
	const collator = new Intl.Collator(locale)
	return CALLING_COUNTRIES.map((entry) => ({
		...entry,
		name: names.of(entry.country) ?? entry.country,
	})).sort((a, b) => collator.compare(a.name, b.name))
}
