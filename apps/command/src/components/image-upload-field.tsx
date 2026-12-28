import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { UploadError, uploadImage } from '@/lib/upload'
import { cn } from '@/lib/utils'

interface ImageUploadFieldProps {
	id: string
	label: string
	currentUrl: string | null | undefined
	onUploaded: (url: string) => void
	onRemoved?: () => void
	// A person's photo previews round, as everywhere it is shown.
	round?: boolean
	description?: string
}

export function ImageUploadField({
	id,
	label,
	currentUrl,
	onUploaded,
	onRemoved,
	round = false,
	description,
}: ImageUploadFieldProps) {
	const { t } = useTranslation()
	const inputRef = useRef<HTMLInputElement>(null)
	const [isUploading, setIsUploading] = useState(false)
	const [error, setError] = useState<string | null>(null)

	async function onFileChange(event: React.ChangeEvent<HTMLInputElement>) {
		const file = event.target.files?.[0]
		event.target.value = ''
		if (!file) return
		setError(null)
		setIsUploading(true)
		try {
			const url = await uploadImage(file)
			onUploaded(url)
		} catch (err) {
			const code = err instanceof UploadError ? err.code : 'UNKNOWN'
			setError(t(`common.uploadError.${code}`))
		} finally {
			setIsUploading(false)
		}
	}

	return (
		<FormField
			id={id}
			label={label}
			error={error ?? undefined}
			description={error ? undefined : description}
		>
			<div className="flex items-center gap-3">
				{currentUrl && (
					<img
						src={currentUrl}
						alt=""
						className={cn(
							'size-12 border border-border object-cover',
							round ? 'rounded-full' : 'rounded-lg',
						)}
					/>
				)}
				<input
					ref={inputRef}
					id={id}
					type="file"
					accept="image/png,image/jpeg,image/webp"
					className="hidden"
					onChange={onFileChange}
				/>
				<Button
					type="button"
					variant="outline"
					size="sm"
					disabled={isUploading}
					aria-describedby={error ? `${id}-error` : description ? `${id}-description` : undefined}
					onClick={() => inputRef.current?.click()}
				>
					{isUploading ? t('common.uploading') : t('common.uploadImage')}
				</Button>
				{currentUrl && onRemoved && (
					<Button type="button" variant="ghost" size="sm" onClick={onRemoved}>
						{t('common.removeImage')}
					</Button>
				)}
			</div>
		</FormField>
	)
}
