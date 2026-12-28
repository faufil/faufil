import { z } from 'zod'

// « Couleur » and « Opacité » : « Fixe » (the Calque's own color or fill
// opacity, inherited as before) or one value per class of a text attribute. The
// eight classes are saved with the style; any other value takes `other`. Same
// pattern as layerColorSchema / layerFillOpacitySchema, kept here to avoid a cycle.
const ruleColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/)
const ruleOpacitySchema = z.number().int().min(0).max(100)
export const MAX_ATTRIBUTE_CLASSES = 8
const classValueSchema = z.string().min(1).max(500)
const attributeKeySchema = z.string().min(1).max(100)

// A number attribute: steps (`breaks` = lower bound of each step, then
// the upper bound of the last; 1 to 9 steps) or a gradient between two bounds.
// Colors come from a ramp, opacities run between two percentages.
export const colorRampSchema = z.enum(['violet', 'ocre', 'teal', 'blue', 'red'])
export type ColorRamp = z.infer<typeof colorRampSchema>
const breaksSchema = z.array(z.number().finite()).min(2).max(10)
// The number of steps asked for; equal values can leave fewer in `breaks`.
const stepCountSchema = z.number().int().min(2).max(9)
const boundSchema = z.number().finite()

export const colorRuleSchema = z.discriminatedUnion('mode', [
	z.object({ mode: z.literal('fixed') }),
	z.object({
		mode: z.literal('steps'),
		attribute: attributeKeySchema,
		ramp: colorRampSchema,
		breaks: breaksSchema,
		count: stepCountSchema,
	}),
	z.object({
		mode: z.literal('gradient'),
		attribute: attributeKeySchema,
		ramp: colorRampSchema,
		min: boundSchema,
		max: boundSchema,
	}),
	z.object({
		mode: z.literal('classes'),
		attribute: attributeKeySchema,
		classes: z
			.array(z.object({ value: classValueSchema, color: ruleColorSchema }))
			.max(MAX_ATTRIBUTE_CLASSES),
		other: ruleColorSchema,
	}),
])
export type ColorRule = z.infer<typeof colorRuleSchema>

export const opacityRuleSchema = z.discriminatedUnion('mode', [
	z.object({ mode: z.literal('fixed') }),
	z.object({
		mode: z.literal('steps'),
		attribute: attributeKeySchema,
		from: ruleOpacitySchema,
		to: ruleOpacitySchema,
		breaks: breaksSchema,
		count: stepCountSchema,
	}),
	z.object({
		mode: z.literal('gradient'),
		attribute: attributeKeySchema,
		from: ruleOpacitySchema,
		to: ruleOpacitySchema,
		min: boundSchema,
		max: boundSchema,
	}),
	z.object({
		mode: z.literal('classes'),
		attribute: attributeKeySchema,
		classes: z
			.array(z.object({ value: classValueSchema, opacity: ruleOpacitySchema }))
			.max(MAX_ATTRIBUTE_CLASSES),
		other: ruleOpacitySchema,
	}),
])
export type OpacityRule = z.infer<typeof opacityRuleSchema>
