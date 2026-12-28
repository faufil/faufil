import {
	API_KEY_DEFAULT_EXPIRY_DAYS,
	API_KEY_DEFAULT_RATE_LIMIT_PER_HOUR,
	API_KEY_EXPIRY_DAY_CHOICES,
	API_KEY_MAX_RATE_LIMIT_PER_HOUR,
	INSTANCE_API_KEY_PERMISSIONS,
	type InstanceApiKeyPermission,
	instanceApiKeyPermissionSchema,
} from '@faufil/domain'
import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { useTRPC } from '@/lib/trpc'

import { SecretOnce } from './secret-once'

const key = 'instanceAdmin.apiKeys'

// ':' is i18next's namespace separator, so the label key uses '_'.
export function permissionLabelKey(permission: string): string {
	return `${key}.permissions.${permission.replaceAll(':', '_')}`
}

// In a dialog: a name and the one permission the key carries, and
// how long it lives and how many requests an hour it may make. The clear key
// then shows once in the same dialog.
export function CreateApiKeyDialog({
	open,
	onOpenChange,
	onCreated,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	onCreated: () => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const [name, setName] = useState('')
	const [permission, setPermission] = useState<InstanceApiKeyPermission>(
		INSTANCE_API_KEY_PERMISSIONS[0],
	)
	const [expiresInDays, setExpiresInDays] = useState<number>(API_KEY_DEFAULT_EXPIRY_DAYS)
	const [rateLimit, setRateLimit] = useState(String(API_KEY_DEFAULT_RATE_LIMIT_PER_HOUR))
	const [createdKey, setCreatedKey] = useState<string | null>(null)
	const [confirmed, setConfirmed] = useState(false)
	const create = useMutation(
		trpc.instanceApiKey.create.mutationOptions({
			onSuccess: (created) => {
				setCreatedKey(created.key)
				onCreated()
			},
		}),
	)
	const { reset } = create

	useEffect(() => {
		if (!open) return
		setName('')
		setExpiresInDays(API_KEY_DEFAULT_EXPIRY_DAYS)
		setRateLimit(String(API_KEY_DEFAULT_RATE_LIMIT_PER_HOUR))
		setCreatedKey(null)
		setConfirmed(false)
		reset()
	}, [open, reset])

	function onSubmit(event: FormEvent) {
		event.preventDefault()
		const trimmed = name.trim()
		if (trimmed && rateLimitPerHour !== null && !create.isPending) {
			create.mutate({ name: trimmed, permission, expiresInDays, rateLimitPerHour })
		}
	}

	const parsedRateLimit = Number(rateLimit)
	const rateLimitPerHour =
		Number.isInteger(parsedRateLimit) &&
		parsedRateLimit >= 1 &&
		parsedRateLimit <= API_KEY_MAX_RATE_LIMIT_PER_HOUR
			? parsedRateLimit
			: null

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{t(createdKey ? `${key}.createdTitle` : `${key}.createAction`)}</DialogTitle>
					{createdKey ? null : <DialogDescription>{t(`${key}.subtitle`)}</DialogDescription>}
				</DialogHeader>
				{createdKey ? (
					<div className="flex flex-col gap-4">
						<SecretOnce secret={createdKey} />
						<DialogFooter className="items-center sm:justify-between">
							<label className="flex items-center gap-2 text-sm">
								<input
									type="checkbox"
									className="size-4 accent-primary"
									checked={confirmed}
									onChange={(event) => setConfirmed(event.target.checked)}
								/>
								{t(`${key}.copiedConfirm`)}
							</label>
							<Button disabled={!confirmed} onClick={() => onOpenChange(false)}>
								{t(`${key}.done`)}
							</Button>
						</DialogFooter>
					</div>
				) : (
					<form className="flex flex-col gap-4" onSubmit={onSubmit}>
						<FormField id="api-key-name" label={t(`${key}.nameLabel`)}>
							<Input
								id="api-key-name"
								required
								maxLength={100}
								value={name}
								onChange={(event) => setName(event.target.value)}
								placeholder={t(`${key}.namePlaceholder`)}
							/>
						</FormField>
						<FormField id="api-key-permission" label={t(`${key}.permissionLabel`)}>
							<Select
								id="api-key-permission"
								value={permission}
								onChange={(event) =>
									setPermission(instanceApiKeyPermissionSchema.parse(event.target.value))
								}
							>
								{INSTANCE_API_KEY_PERMISSIONS.map((value) => (
									<option key={value} value={value}>
										{t(permissionLabelKey(value))}
									</option>
								))}
							</Select>
						</FormField>
						<FormField id="api-key-expiry" label={t(`${key}.expiryLabel`)}>
							<Select
								id="api-key-expiry"
								value={String(expiresInDays)}
								onChange={(event) => setExpiresInDays(Number(event.target.value))}
							>
								{API_KEY_EXPIRY_DAY_CHOICES.map((days) => (
									<option key={days} value={days}>
										{t(`${key}.expiryDays`, { count: days })}
									</option>
								))}
							</Select>
						</FormField>
						<FormField id="api-key-rate-limit" label={t(`${key}.rateLimitLabel`)}>
							<Input
								id="api-key-rate-limit"
								type="number"
								inputMode="numeric"
								min={1}
								max={API_KEY_MAX_RATE_LIMIT_PER_HOUR}
								step={1}
								required
								value={rateLimit}
								aria-invalid={rateLimitPerHour === null ? true : undefined}
								onChange={(event) => setRateLimit(event.target.value)}
							/>
						</FormField>
						{create.isError && (
							<p role="alert" className="text-sm text-destructive">
								{t(`${key}.errorCreate`)}
							</p>
						)}
						<DialogFooter>
							<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
								{t('common.cancel')}
							</Button>
							<Button
								type="submit"
								disabled={!name.trim() || rateLimitPerHour === null || create.isPending}
							>
								{t(`${key}.createSubmit`)}
							</Button>
						</DialogFooter>
					</form>
				)}
			</DialogContent>
		</Dialog>
	)
}
