import { type ZodErrorMap, ZodIssueCode, z } from 'zod'

type Translate = (key: string, options?: Record<string, unknown>) => string

// Zod's own messages are English (« String must contain at least 1 character(s) »),
// and every form of the App Coordination shows them as they come. This map gives each one
// its translated text. A message a schema sets itself is kept: zod only asks the map for the
// issues that carry none.
export function createZodErrorMap(t: Translate): ZodErrorMap {
	return (issue, ctx) => ({ message: translateIssue(issue, t) ?? ctx.defaultError })
}

function translateIssue(issue: Parameters<ZodErrorMap>[0], t: Translate): string | undefined {
	switch (issue.code) {
		case ZodIssueCode.invalid_type:
			if (issue.received === 'undefined' || issue.received === 'null') {
				return t('common.validation.required')
			}
			// `.int()` refuses 12.5 as an `integer` expected.
			if (issue.expected === 'integer') return t('common.validation.wholeNumber')
			if (issue.expected === 'number') return t('common.validation.notNumber')
			return t('common.validation.invalid')
		case ZodIssueCode.too_small:
			return tooSmall(issue, t)
		case ZodIssueCode.too_big:
			return tooBig(issue, t)
		case ZodIssueCode.invalid_string:
			if (issue.validation === 'email') return t('common.validation.email')
			if (issue.validation === 'url') return t('common.validation.url')
			return t('common.validation.invalid')
		case ZodIssueCode.invalid_enum_value:
		case ZodIssueCode.invalid_literal:
			return t('common.validation.choice')
		default:
			return t('common.validation.invalid')
	}
}

function tooSmall(issue: z.ZodTooSmallIssue, t: Translate): string {
	const minimum = Number(issue.minimum)
	if (issue.type === 'string') {
		return minimum <= 1
			? t('common.validation.required')
			: t('common.validation.tooShort', { minimum })
	}
	if (issue.type === 'number' || issue.type === 'bigint') {
		const bound = issue.inclusive ? minimum : minimum + 1
		return t('common.validation.numberMin', { minimum: bound })
	}
	if (issue.type === 'array' || issue.type === 'set') {
		return minimum <= 1
			? t('common.validation.required')
			: t('common.validation.tooFew', { minimum })
	}
	return t('common.validation.invalid')
}

function tooBig(issue: z.ZodTooBigIssue, t: Translate): string {
	const maximum = Number(issue.maximum)
	if (issue.type === 'string') return t('common.validation.tooLong', { maximum })
	if (issue.type === 'number' || issue.type === 'bigint') {
		const bound = issue.inclusive ? maximum : maximum - 1
		return t('common.validation.numberMax', { maximum: bound })
	}
	if (issue.type === 'array' || issue.type === 'set') {
		return t('common.validation.tooMany', { maximum })
	}
	return t('common.validation.invalid')
}

// Installed once at start: the map reads `t` on each issue, so a language change applies
// to the next validation.
export function installZodErrorMap(t: Translate): void {
	z.setErrorMap(createZodErrorMap(t))
}
