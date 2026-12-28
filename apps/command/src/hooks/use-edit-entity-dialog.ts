import { zodResolver } from '@hookform/resolvers/zod'
import type { UseMutationResult } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import type { ZodTypeAny, z } from 'zod'

interface UseEditEntityDialogArgs<TSchema extends ZodTypeAny> {
	schema: TSchema
	values: (z.infer<TSchema> & { id: string }) | undefined
	onClose: () => void
	// Result/error types aren't consumed here — only .mutateAsync/.isPending are used.
	mutation: UseMutationResult<unknown, unknown, z.infer<TSchema>>
	// Reshapes the validated form values before they reach the mutation — e.g. to
	// drop a field the form only carries for display and must never resend as a
	// side effect of an unrelated save. Defaults to sending the form as-is.
	transform?: (values: z.infer<TSchema>) => z.infer<TSchema>
}

export function useEditEntityDialog<TSchema extends ZodTypeAny>({
	schema,
	values,
	onClose,
	mutation,
	transform,
}: UseEditEntityDialogArgs<TSchema>) {
	type TInput = z.infer<TSchema>
	const {
		register,
		handleSubmit,
		reset,
		resetField,
		setValue,
		watch,
		formState: { errors, isSubmitting, dirtyFields },
	} = useForm<TInput>({ resolver: zodResolver(schema) })

	// This dialog is a single persistent instance reused across whichever row is
	// currently selected — react-hook-form only applies `defaultValues` once at
	// mount, so the form must be explicitly reset whenever a different row opens.
	// Keyed on `values.id` rather than `values` itself so an unrelated parent
	// re-render (new object, same row) doesn't clobber in-progress edits.
	const valuesId = values?.id
	// biome-ignore lint/correctness/useExhaustiveDependencies: intentionally keyed on the id, see comment above
	useEffect(() => {
		if (values) reset(values)
	}, [valuesId])

	async function onSubmit(input: TInput) {
		try {
			await mutation.mutateAsync(transform ? transform(input) : input)
			onClose()
		} catch {
			// Mutation failure surfaces via mutation.error/isError; no dedicated error UI
			// wired up yet (same pre-existing gap as the create-dialog hook).
		}
	}

	return {
		register,
		setValue,
		resetField,
		watch,
		errors,
		dirtyFields,
		isSubmitting: isSubmitting || mutation.isPending,
		onSubmit: handleSubmit(onSubmit),
	}
}
