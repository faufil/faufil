import { updateOperationInputSchema, updateOrganizationInputSchema } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { beforeAll, describe, expect, it } from 'vitest'
import { z } from 'zod'

import { createZodErrorMap } from './zod-error-map'

const fr = createI18nInstance('fr')
const en = createI18nInstance('en')

beforeAll(async () => {
	for (const i18n of [fr, en]) {
		if (!i18n.isInitialized) {
			await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
		}
	}
})

function messages(schema: z.ZodTypeAny, value: unknown, lang = fr): string[] {
	const result = schema.safeParse(value, { errorMap: createZodErrorMap(lang.t) })
	return result.success ? [] : result.error.issues.map((issue) => issue.message)
}

const id = '11111111-1111-1111-1111-111111111111'

// « String must contain at least 1 character(s) » showed under an empty name.
describe('createZodErrorMap', () => {
	it('says an empty or blank name is required, in French', () => {
		expect(messages(updateOperationInputSchema, { id, name: '' })).toEqual(['Obligatoire.'])
		expect(messages(updateOrganizationInputSchema, { id, name: '   ' })).toEqual(['Obligatoire.'])
	})

	it('speaks English in English', () => {
		expect(messages(updateOperationInputSchema, { id, name: '' }, en)).toEqual(['Required.'])
	})

	it('translates lengths, bounds, formats and choices', () => {
		expect(messages(z.string().min(3), 'ab')).toEqual(['Au moins 3 caractères.'])
		expect(messages(z.string().max(5), 'abcdefg')).toEqual(['5 caractères au plus.'])
		expect(messages(z.number().min(1), 0)).toEqual(['Au moins 1.'])
		expect(messages(z.number().positive(), 0)).toEqual(['Au moins 1.'])
		expect(messages(z.number().max(99), 100)).toEqual(['99 au plus.'])
		expect(messages(z.number().int(), 1.5)).toEqual(['Saisissez un nombre entier.'])
		expect(messages(z.number(), 'abc')).toEqual(['Saisissez un nombre.'])
		expect(messages(z.string().email(), 'nope')).toEqual(['Adresse e-mail invalide.'])
		expect(messages(z.string().url(), 'nope')).toEqual(['Adresse web invalide.'])
		expect(messages(z.enum(['A', 'B']), 'C')).toEqual(['Choisissez une valeur de la liste.'])
		expect(messages(z.object({ name: z.string() }), {})).toEqual(['Obligatoire.'])
	})

	it('keeps a message the schema sets itself', () => {
		expect(messages(z.string().min(1, 'own message'), '')).toEqual(['own message'])
	})

	it('never lets zod English through in French', () => {
		const english = /\b(must|expected|required|invalid|received)\b/i
		const cases: Array<[z.ZodTypeAny, unknown]> = [
			[z.string().uuid(), 'x'],
			[z.string().regex(/^a$/), 'b'],
			[z.array(z.string()).min(2), ['a']],
			[z.literal('a'), 'b'],
			[z.date(), 'x'],
		]
		for (const [schema, value] of cases) {
			for (const message of messages(schema, value)) expect(message).not.toMatch(english)
		}
	})
})
