import { ImageIcon } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

// The claim page's optional logo. The file stays in the browser until the
// account exists: the page uploads it after sign-in (`arriveAfterOrgInviteClaim`),
// since there is no upload route without a session. Same formats as Identité.
export function OrgInviteLogoField({
	file,
	onChange,
}: {
	file: File | null
	onChange: (file: File | null) => void
}) {
	const { t } = useTranslation()
	const inputRef = useRef<HTMLInputElement>(null)
	const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
	useEffect(
		() => () => {
			if (previewUrl) URL.revokeObjectURL(previewUrl)
		},
		[previewUrl],
	)

	return (
		<div className="flex flex-col gap-1.5">
			<span id="org-invite-logo-label" className="text-sm leading-none font-medium">
				{t('orgInvite.logoLabel')}
			</span>
			<div className="flex items-center gap-4">
				{previewUrl ? (
					<img src={previewUrl} alt="" className="size-14 rounded-xl border object-cover" />
				) : (
					<span className="flex size-14 items-center justify-center rounded-xl bg-muted text-muted-foreground">
						<ImageIcon className="size-6" aria-hidden="true" />
					</span>
				)}
				<input
					ref={inputRef}
					type="file"
					accept="image/png,image/jpeg,image/webp"
					className="hidden"
					aria-labelledby="org-invite-logo-label"
					onChange={(event) => {
						onChange(event.target.files?.[0] ?? null)
						event.target.value = ''
					}}
				/>
				<Button
					type="button"
					variant="outline"
					aria-describedby="org-invite-logo-label"
					onClick={() => inputRef.current?.click()}
				>
					{t(file ? 'orgInvite.logoChange' : 'orgInvite.logoChoose')}
				</Button>
				{file && (
					<Button type="button" variant="ghost" onClick={() => onChange(null)}>
						{t('common.removeImage')}
					</Button>
				)}
			</div>
		</div>
	)
}
