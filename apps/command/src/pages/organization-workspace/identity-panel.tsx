import { updateOrganizationInputSchema } from '@faufil/domain'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Upload } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { SavedIndicator, SettingError, useSettingSave } from '@/components/setting-row'
import { TextSettingField } from '@/components/text-setting-field'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { HelpHint } from '@/components/ui/help-hint'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'
import { UploadError, uploadImage } from '@/lib/upload'
import { cn } from '@/lib/utils'
import { SettingsPageHead } from './organization-settings-parts'

type OrganizationRow = RouterOutputs['organization']['get']

// The sigle is trimmed like the name: « SDV » is the same tag with or without spaces around.
const organizationTagSchema = z.string().trim().min(1)

// Name, tag and logo ("Identité", org-05) apart from the retention window and
// deletion ("Réglages"). Read-only unless `canManage`: `organization.update` is
// Admin-or-Éditeur on the server, so a Membre sees the values without a field to change.
// Each value saves on its own (the common save rules): name and tag on leaving the field or
// with Enter, the logo as soon as it is chosen or removed.
export function IdentityPanel({
	organization,
	canManage,
}: {
	organization: NonNullable<OrganizationRow>
	canManage: boolean
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const updateOrganization = useMutation(
		trpc.organization.update.mutationOptions({
			meta: { suppressErrorToast: true },
			onSuccess: () => {
				queryClient.invalidateQueries({ queryKey: trpc.organization.list.queryKey() })
				queryClient.invalidateQueries({
					queryKey: trpc.organization.get.queryKey({ id: organization.id }),
				})
			},
		}),
	)
	const update = (changes: { name?: string; tag?: string; logoUrl?: string | null }) =>
		updateOrganization.mutateAsync({ id: organization.id, ...changes })

	return (
		<div className="flex max-w-2xl flex-col gap-6">
			<div className="flex flex-col gap-1">
				<SettingsPageHead
					title={t('organizationWorkspace.nav.identity')}
					subtitle={t('organizationWorkspace.identityPage.subtitle')}
				/>
				{!canManage && (
					<p className="text-sm text-muted-foreground">
						{t('organizationWorkspace.identityPage.readOnly')}
					</p>
				)}
			</div>

			<Card>
				<CardContent className="flex flex-col gap-6 py-2">
					<OrganizationLogoField
						logoUrl={organization.logoUrl}
						tag={organization.tag}
						onChange={canManage ? (logoUrl) => update({ logoUrl }) : undefined}
					/>
					<TextSettingField
						label={t('organizations.name')}
						value={organization.name}
						schema={updateOrganizationInputSchema.innerType().shape.name.unwrap()}
						disabled={!canManage}
						onSave={(name) => update({ name })}
					/>
					<TextSettingField
						label={t('organizations.tag')}
						help={<HelpHint i18nKey="organizations.tagHelp" />}
						value={organization.tag}
						schema={organizationTagSchema}
						disabled={!canManage}
						onSave={(tag) => update({ tag })}
						inputClassName="w-36"
					/>
				</CardContent>
			</Card>
		</div>
	)
}

// org-05 — the logo as a large square, the sigle standing in when there is none.
// Without `onChange` (read-only), the square alone: no upload controls.
function OrganizationLogoField({
	logoUrl,
	tag,
	onChange,
}: {
	logoUrl: string | null | undefined
	tag: string
	onChange?: (url: string | null) => Promise<unknown>
}) {
	const { t } = useTranslation()
	const inputRef = useRef<HTMLInputElement>(null)
	const [isUploading, setIsUploading] = useState(false)
	const [error, setError] = useState<string | null>(null)
	const save = useSettingSave()
	const errorId = useId()

	async function onFileChange(event: React.ChangeEvent<HTMLInputElement>) {
		const file = event.target.files?.[0]
		event.target.value = ''
		if (!file || !onChange) return
		setError(null)
		setIsUploading(true)
		let url: string
		try {
			url = await uploadImage(file)
		} catch (err) {
			setError(t(`common.uploadError.${err instanceof UploadError ? err.code : 'UNKNOWN'}`))
			setIsUploading(false)
			return
		}
		setIsUploading(false)
		await save.run(() => onChange(url))
	}

	return (
		<div className="flex items-center gap-4">
			{logoUrl ? (
				<img src={logoUrl} alt="" className="size-18 rounded-xl border object-cover" />
			) : (
				<span
					className={cn(
						'flex size-18 items-center justify-center rounded-xl bg-primary p-1.5 text-center leading-tight font-semibold break-all text-primary-foreground',
						tag.length > 4 ? 'text-sm' : 'text-xl',
					)}
				>
					{tag}
				</span>
			)}
			{onChange && (
				<div className="flex flex-col items-start gap-1.5">
					<input
						ref={inputRef}
						type="file"
						accept="image/png,image/jpeg,image/webp"
						className="hidden"
						aria-label={t('organizations.logo')}
						onChange={onFileChange}
					/>
					<div className="flex items-center gap-2">
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={isUploading}
							aria-describedby={
								[error && `${errorId}-upload`, save.state.kind === 'error' && errorId]
									.filter(Boolean)
									.join(' ') || undefined
							}
							onClick={() => inputRef.current?.click()}
						>
							<Upload />
							{isUploading ? t('common.uploading') : t('organizations.logoChange')}
						</Button>
						{logoUrl && (
							<Button
								type="button"
								variant="ghost"
								size="sm"
								onClick={() => void save.run(() => onChange(null))}
							>
								{t('common.removeImage')}
							</Button>
						)}
						<SavedIndicator state={save.state} />
					</div>
					<p className="text-xs text-muted-foreground">{t('organizations.logoFormat')}</p>
					{error && (
						<p id={`${errorId}-upload`} role="alert" className="text-sm text-destructive">
							{error}
						</p>
					)}
					<SettingError id={errorId} state={save.state} />
				</div>
			)}
		</div>
	)
}
