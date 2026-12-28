import {
	APPLICATION_KINDS,
	APPLICATION_PERMISSIONS,
	type ApplicationKind,
	type ApplicationPermission,
	isAllowedRedirectUri,
} from '@faufil/domain'
import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { HelpHint } from '@/components/ui/help-hint'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { PERMISSION_LABEL_KEYS } from '@/lib/application-permission-labels'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

import { CopyButton, SecretOnce } from './secret-once'

export type DeclaredApplication = RouterOutputs['instanceApplication']['declare']

function parseRedirectUris(text: string): string[] {
	return text
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean)
}

const key = 'instanceAdmin.applications'

// « Déclarer une application » in a dialog. Once declared, the same dialog shows
// the identifier and, for a website, the secret: once, never in a banner above the list.
export function DeclareApplicationDialog({
	open,
	onOpenChange,
	onDeclared,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	onDeclared: () => void
}) {
	const { t } = useTranslation()
	const [declared, setDeclared] = useState<DeclaredApplication | null>(null)
	const [confirmed, setConfirmed] = useState(false)

	useEffect(() => {
		if (!open) return
		setDeclared(null)
		setConfirmed(false)
	}, [open])

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>
						{declared
							? t(`${key}.declaredTitle`, { name: declared.name })
							: t(`${key}.declareAction`)}
					</DialogTitle>
					{declared ? null : (
						<DialogDescription>{t(`${key}.declareDescription`)}</DialogDescription>
					)}
				</DialogHeader>
				{declared ? (
					<div className="flex flex-col gap-4">
						<div className="flex items-center gap-2 text-sm">
							<span className="text-muted-foreground">{t(`${key}.clientIdLabel`)}</span>
							<code className="rounded bg-muted px-2 py-1 font-mono">{declared.clientId}</code>
							<CopyButton value={declared.clientId} label={t(`${key}.copyClientId`)} iconOnly />
						</div>
						{declared.clientSecret ? (
							<SecretOnce secret={declared.clientSecret} label={t(`${key}.secretTitle`)} />
						) : null}
						<DialogFooter className="items-center sm:justify-between">
							{declared.clientSecret ? (
								<label className="flex items-center gap-2 text-sm">
									<input
										type="checkbox"
										className="size-4 accent-primary"
										checked={confirmed}
										onChange={(event) => setConfirmed(event.target.checked)}
									/>
									{t(`${key}.secretCopiedConfirm`)}
								</label>
							) : (
								<span />
							)}
							<Button
								disabled={Boolean(declared.clientSecret) && !confirmed}
								onClick={() => onOpenChange(false)}
							>
								{t(`${key}.done`)}
							</Button>
						</DialogFooter>
					</div>
				) : (
					<DeclareApplicationForm
						onCancel={() => onOpenChange(false)}
						onDeclared={(created) => {
							setDeclared(created)
							onDeclared()
						}}
					/>
				)}
			</DialogContent>
		</Dialog>
	)
}

// Name, kind, return addresses (one per line) and the permissions the Application
// may ask for. A wrong address is named before anything is sent.
function DeclareApplicationForm({
	onCancel,
	onDeclared,
}: {
	onCancel: () => void
	onDeclared: (declared: DeclaredApplication) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const [name, setName] = useState('')
	const [kind, setKind] = useState<ApplicationKind>('installed')
	const [redirectText, setRedirectText] = useState('')
	const [permissions, setPermissions] = useState<ApplicationPermission[]>([])

	const declare = useMutation(
		trpc.instanceApplication.declare.mutationOptions({ onSuccess: onDeclared }),
	)

	const redirectUris = parseRedirectUris(redirectText)
	const invalidUri = redirectUris.find((uri) => !isAllowedRedirectUri(uri))
	const canSubmit =
		name.trim() !== '' && redirectUris.length > 0 && !invalidUri && permissions.length > 0

	function togglePermission(permission: ApplicationPermission, checked: boolean) {
		setPermissions((current) =>
			APPLICATION_PERMISSIONS.filter((value) =>
				value === permission ? checked : current.includes(value),
			),
		)
	}

	function handleSubmit(event: FormEvent) {
		event.preventDefault()
		if (!canSubmit || declare.isPending) return
		declare.mutate({ name: name.trim(), kind, redirectUris, permissions })
	}

	return (
		<form onSubmit={handleSubmit} className="flex flex-col gap-4">
			<label htmlFor="application-name" className="flex flex-col gap-1 text-sm">
				<span className="text-muted-foreground">{t('instanceAdmin.applications.nameLabel')}</span>
				<Input
					id="application-name"
					required
					maxLength={100}
					value={name}
					onChange={(e) => setName(e.target.value)}
				/>
			</label>

			<fieldset className="flex flex-col gap-1 text-sm">
				<legend className="flex items-center gap-1 text-muted-foreground">
					{t('instanceAdmin.applications.kindLabel')}
					<HelpHint i18nKey="instanceAdmin.applications.kindHelp" />
				</legend>
				<div className="flex flex-wrap gap-4">
					{APPLICATION_KINDS.map((value) => (
						<label key={value} className="flex items-center gap-2">
							<input
								type="radio"
								className="size-4 accent-primary"
								name="application-kind"
								value={value}
								checked={kind === value}
								onChange={() => setKind(value)}
							/>
							{t(`instanceAdmin.applications.kinds.${value}`)}
						</label>
					))}
				</div>
			</fieldset>

			<label htmlFor="application-redirect-uris" className="flex flex-col gap-1 text-sm">
				<span className="flex items-center gap-1 text-muted-foreground">
					{t('instanceAdmin.applications.redirectUrisLabel')}
				</span>
				<Textarea
					id="application-redirect-uris"
					rows={3}
					value={redirectText}
					onChange={(e) => setRedirectText(e.target.value)}
					aria-invalid={invalidUri ? true : undefined}
					className="font-mono text-xs"
				/>
			</label>
			{invalidUri ? (
				<p className="text-sm text-destructive">
					{t('instanceAdmin.applications.invalidRedirectUri', { uri: invalidUri })}
				</p>
			) : null}

			<fieldset className="flex flex-col gap-1 text-sm">
				<legend className="text-muted-foreground">
					{t('instanceAdmin.applications.permissionsLabel')}
				</legend>
				{APPLICATION_PERMISSIONS.map((permission) => (
					<label key={permission} className="flex items-center gap-2">
						<input
							type="checkbox"
							className="size-4 accent-primary"
							checked={permissions.includes(permission)}
							onChange={(e) => togglePermission(permission, e.target.checked)}
						/>
						{t(PERMISSION_LABEL_KEYS[permission])}
					</label>
				))}
			</fieldset>

			{declare.isError ? (
				<p role="alert" className="text-sm text-destructive">
					{t('instanceAdmin.applications.errorDeclare')}
				</p>
			) : null}
			<DialogFooter>
				<Button type="button" variant="outline" onClick={onCancel}>
					{t('common.cancel')}
				</Button>
				<Button type="submit" disabled={!canSubmit || declare.isPending}>
					{t('instanceAdmin.applications.declareSubmit')}
				</Button>
			</DialogFooter>
		</form>
	)
}
