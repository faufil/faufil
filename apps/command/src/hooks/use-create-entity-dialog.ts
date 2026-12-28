import { zodResolver } from '@hookform/resolvers/zod'
import type { UseMutationResult } from '@tanstack/react-query'
import { useState } from 'react'
import { type DefaultValues, useForm } from 'react-hook-form'
import type { ZodTypeAny, z } from 'zod'

interface UseCreateEntityDialogArgs<TSchema extends ZodTypeAny> {
	schema: TSchema
	defaultValues?: DefaultValues<z.infer<TSchema>>
	// Result/error types aren't consumed here — only .mutateAsync/.isPending are used.
	mutation: UseMutationResult<unknown, unknown, z.infer<TSchema>>
	// Lets a caller (the POI panel's "Nouveau type…" entry) drive
	// the dialog's open state itself, instead of only ever opening from this hook's own
	// trigger button. Both omitted (the default): the hook keeps owning its
	// own `open` state exactly as before, so every existing call site (Paramètres →
	// Modèles) is unaffected.
	open?: boolean
	onOpenChange?: (open: boolean) => void
}

export function useCreateEntityDialog<TSchema extends ZodTypeAny>({
	schema,
	defaultValues,
	mutation,
	open: controlledOpen,
	onOpenChange: controlledOnOpenChange,
}: UseCreateEntityDialogArgs<TSchema>) {
	type TInput = z.infer<TSchema>
	const [uncontrolledOpen, setUncontrolledOpen] = useState(false)
	const open = controlledOpen ?? uncontrolledOpen
	const setOpen = controlledOnOpenChange ?? setUncontrolledOpen
	const {
		register,
		handleSubmit,
		reset,
		setValue,
		watch,
		formState: { errors, isSubmitting },
	} = useForm<TInput>({ resolver: zodResolver(schema), defaultValues })

	async function onSubmit(input: TInput) {
		try {
			await mutation.mutateAsync(input)
			reset(defaultValues)
			setOpen(false)
		} catch {
			// Mutation failure surfaces via mutation.error/isError; no dedicated error UI
			// wired up yet for create dialogs (pre-existing gap, not introduced here) — this
			// catch only prevents an unhandled rejection now that we await mutateAsync.
		}
	}

	return {
		open,
		setOpen,
		register,
		setValue,
		watch,
		errors,
		isSubmitting: isSubmitting || mutation.isPending,
		onSubmit: handleSubmit(onSubmit),
	}
}
