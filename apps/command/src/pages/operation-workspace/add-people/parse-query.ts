import { z } from 'zod'

// What the single « Nom ou adresses e-mail » field holds: nothing, a name to
// search, or a list of addresses (one line each in the window).

export const MAX_ADDRESSES = 50

export interface AddressEntry {
	// Normalized: the address shown is the one that will be sent.
	email: string
	valid: boolean
}

export type ParsedQuery =
	| { mode: 'empty' }
	| { mode: 'name'; text: string }
	| { mode: 'addresses'; entries: AddressEntry[]; ignoredCount: number; tooMany: boolean }

const emailSchema = z.string().email()

function normalizeAddress(raw: string): string {
	return raw
		.trim()
		.toLowerCase()
		.replace(/^mailto:/, '')
		.replace(/^["'(<[]+|["')>\]]+$/g, '')
		.replace(/\.+$/, '')
}

// A one-line field drops line breaks and glues the addresses together: a paste from
// a spreadsheet or an e-mail gets commas instead.
export function normalizePastedText(text: string): string {
	return text
		.split(/[\r\n\t]+/)
		.map((part) => part.trim())
		.filter((part) => part !== '')
		.join(', ')
}

export function parseQuery(raw: string): ParsedQuery {
	const text = raw.trim()
	if (text === '') return { mode: 'empty' }
	if (!text.includes('@')) return { mode: 'name', text }

	const emails: string[] = []
	let ignoredCount = 0
	for (const chunk of text.split(/[,;\r\n\t]+/)) {
		const bracketed = chunk.match(/<([^>]*)>/)
		if (bracketed?.[1]) {
			emails.push(normalizeAddress(bracketed[1]))
			continue
		}
		const addresses = chunk.split(/\s+/).filter((token) => token.includes('@'))
		// Words beside an address are its name; a chunk with no address is ignored.
		if (addresses.length === 0 && chunk.trim() !== '') ignoredCount++
		for (const address of addresses) emails.push(normalizeAddress(address))
	}
	const unique = [...new Set(emails.filter((email) => email !== ''))]
	return {
		mode: 'addresses',
		entries: unique.map((email) => ({ email, valid: emailSchema.safeParse(email).success })),
		ignoredCount,
		tooMany: unique.length > MAX_ADDRESSES,
	}
}
