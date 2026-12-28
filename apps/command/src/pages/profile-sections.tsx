import { Camera } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { AccountRows } from '@/components/account-section'
import { PersonAvatar } from '@/components/person-avatar'
import { SavedIndicator, SettingError, useSettingSave } from '@/components/setting-row'
import { TextSettingField } from '@/components/text-setting-field'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { authClient } from '@/lib/auth-client'
import { UploadError, uploadImage } from '@/lib/upload'

// The photo and name account settings, pulled out of profile-page.tsx. They
// follow the common save rules, « Enregistré » only once the server has answered.

// Better Auth answers `{ error }` instead of throwing: turned into a throw for `useSettingSave`.
async function updateUser(input: { name?: string; image?: string | null }) {
	const { error } = await authClient.updateUser(input)
	if (error) throw new Error(error.message ?? 'updateUser failed')
}

function PhotoControl({ name, image }: { name: string; image: string | null }) {
	const { t } = useTranslation()
	const { refetch } = authClient.useSession()
	const inputRef = useRef<HTMLInputElement>(null)
	const errorId = useId()
	const save = useSettingSave()
	const [busy, setBusy] = useState(false)

	async function change(task: () => Promise<void>) {
		setBusy(true)
		await save.run(async () => {
			await task()
			await refetch()
		})
		setBusy(false)
	}

	async function onFileChange(event: React.ChangeEvent<HTMLInputElement>) {
		const file = event.target.files?.[0]
		event.target.value = ''
		if (!file) return
		setBusy(true)
		let url: string
		try {
			url = await uploadImage(file)
		} catch (error) {
			setBusy(false)
			const code = error instanceof UploadError ? error.code : 'UNKNOWN'
			return save.fail(t(`common.uploadError.${code}`))
		}
		await change(() => updateUser({ image: url }))
	}

	return (
		<div className="flex items-center gap-4">
			<PersonAvatar name={name} image={image} className="size-[72px] text-2xl" />
			<div className="flex flex-col items-start gap-1.5">
				<input
					ref={inputRef}
					type="file"
					accept="image/png,image/jpeg,image/webp"
					className="hidden"
					aria-describedby={save.state.kind === 'error' ? errorId : undefined}
					onChange={onFileChange}
				/>
				<div className="flex items-center gap-2">
					<Tooltip>
						<TooltipTrigger asChild>
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={busy}
								onClick={() => inputRef.current?.click()}
							>
								<Camera aria-hidden="true" />
								{t('profile.changePhoto')}
							</Button>
						</TooltipTrigger>
						<TooltipContent>{t('profile.avatarVisibility')}</TooltipContent>
					</Tooltip>
					{image && (
						<Button
							type="button"
							variant="ghost"
							size="sm"
							disabled={busy}
							onClick={() => change(() => updateUser({ image: null }))}
						>
							{t('profile.removePhoto')}
						</Button>
					)}
				</div>
				<SavedIndicator state={save.state} />
				<SettingError id={errorId} state={save.state} />
			</div>
		</div>
	)
}

export function ProfileCard({ name, image }: { name: string; image: string | null }) {
	const { t } = useTranslation()
	const { refetch } = authClient.useSession()
	const nameSchema = z.string().trim().min(1, t('profile.nameRequired'))

	return (
		<AccountRows>
			<div className="flex flex-col gap-5 p-5 md:flex-row md:items-center">
				<PhotoControl name={name} image={image} />
				<TextSettingField
					className="flex-1"
					inputClassName="h-10"
					label={t('profile.name')}
					value={name}
					schema={nameSchema}
					disabled={false}
					onSave={async (next) => {
						await updateUser({ name: next })
						await refetch()
					}}
				/>
			</div>
		</AccountRows>
	)
}
