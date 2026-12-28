// (André 2026-12-25): the plain text of an SMS stays in the GSM 7-bit
// basic alphabet (3GPP TS 23.038). One character outside it switches the whole SMS to UCS-2:
// 70 characters per SMS instead of 160, so a message of 2 SMS can become 5.

const GSM_BASIC = new Set(
	'@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà',
)

/** Characters with a closer form in the basic alphabet than dropping their accent. */
const REPLACEMENTS: Record<string, string> = {
	œ: 'oe',
	Œ: 'OE',
	'‘': "'",
	'’': "'",
	'‚': "'",
	'‛': "'",
	'′': "'",
	'“': '"',
	'”': '"',
	'„': '"',
	'«': '"',
	'»': '"',
	'″': '"',
	'–': '-',
	'—': '-',
	'‑': '-',
	'−': '-',
	'…': '...',
	'€': 'EUR',
	'°': ' ',
	'\t': ' ',
	'\u00a0': ' ',
	'\u202f': ' ',
	'\u2009': ' ',
	'[': '(',
	']': ')',
	'{': '(',
	'}': ')',
	'|': '/',
	'\\': '/',
	'~': '-',
	'^': '',
	ç: 'c',
	Ł: 'L',
	ł: 'l',
	Đ: 'D',
	đ: 'd',
	ı: 'i',
}

function toBasic(char: string): string {
	if (GSM_BASIC.has(char)) return char
	const replacement = REPLACEMENTS[char]
	if (replacement !== undefined) return replacement
	// « ô » gives « o »: the letter without its accent, when that letter is in the alphabet.
	const base = char.normalize('NFD').replace(/\p{M}+/gu, '')
	return [...base].every((c) => GSM_BASIC.has(c)) ? base : ''
}

/**
 * The text of an SMS without accents outside the GSM alphabet, typographic quotes or emoji
 * (« Binôme » gives « Binome », « œ » gives « oe »). The link keeps the real text.
 */
export function toSmsText(text: string): string {
	return Array.from(text.normalize('NFC'), toBasic).join('')
}

export function isGsmText(text: string): boolean {
	return Array.from(text).every((char) => GSM_BASIC.has(char))
}

/** Number of SMS a text takes: GSM 160 / 153 per part, UCS-2 70 / 67 per part. */
export function smsPartCount(text: string): number {
	if (text === '') return 1
	if (isGsmText(text)) return text.length <= 160 ? 1 : Math.ceil(text.length / 153)
	// UCS-2 counts UTF-16 units: an emoji takes two.
	return text.length <= 70 ? 1 : Math.ceil(text.length / 67)
}
