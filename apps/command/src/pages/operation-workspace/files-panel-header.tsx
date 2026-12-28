import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { cn } from '@/lib/utils'

import type { AssetRow } from './dialogs'
import { type FilesSearch, type FilesTotals, localDayKey } from './files-tab-helpers'
import { formatFileSize } from './message-attachments'

export const KINDS = [
	{ kind: 'all', value: undefined, label: 'workspace.files.kind.all' },
	{ kind: 'image', value: 'image', label: 'workspace.files.kind.image' },
	{ kind: 'document', value: 'document', label: 'workspace.files.kind.document' },
] as const

export const PICK_DAY = 'pick'

// « Fichiers 8,4 Mo », then Tous / Photos / Documents with their counts, then the Moyen
// and the day. Every filter is written into the address by `onChange`.
export function FilesPanelHeader({
	search,
	totals,
	assets,
	onChange,
}: {
	search: FilesSearch
	totals: FilesTotals | undefined
	assets: AssetRow[]
	onChange: (patch: Partial<FilesSearch>) => void
}) {
	const { t, i18n } = useTranslation()
	const language = i18n.language || 'en'
	const kind = search.files ?? 'all'
	const shown = totals?.[kind]
	const day = search.fileDay
	const isChosenDay = day !== undefined && day !== 'today' && day !== 'yesterday'

	return (
		<header className="flex flex-col gap-3 border-b px-5 pt-4 pb-3">
			<div className="flex items-baseline gap-2">
				<h2 className="text-lg font-semibold">{t('workspace.tabs.files')}</h2>
				{shown ? (
					<span className="text-sm text-muted-foreground">
						{formatFileSize(shown.size, language)}
					</span>
				) : null}
			</div>
			<div className="flex flex-wrap items-center gap-2">
				{KINDS.map((option) => {
					const active = kind === option.kind
					return (
						<button
							key={option.kind}
							type="button"
							aria-pressed={active}
							onClick={() => onChange({ files: option.value })}
							className={cn(
								'h-9 rounded-full border px-4 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
								active ? 'border-primary/40 bg-primary/15 font-medium' : 'hover:bg-muted',
							)}
						>
							{t(option.label)} {totals?.[option.kind].count ?? ''}
						</button>
					)
				})}
				<div className="flex-1" />
				<Select
					aria-label={t('workspace.files.assetFilter')}
					value={search.fileAsset ?? ''}
					onChange={(event) => onChange({ fileAsset: event.target.value || undefined })}
					className="h-9 w-auto"
				>
					<option value="">{t('workspace.files.allAssets')}</option>
					{assets.map((asset) => (
						<option key={asset.id} value={asset.id}>
							{asset.name}
						</option>
					))}
				</Select>
				<Select
					aria-label={t('workspace.files.dayFilter')}
					value={isChosenDay ? PICK_DAY : (day ?? '')}
					onChange={(event) => {
						const value = event.target.value
						if (value === PICK_DAY) return onChange({ fileDay: localToday() })
						onChange({ fileDay: (value || undefined) as FilesSearch['fileDay'] })
					}}
					className="h-9 w-auto"
				>
					<option value="">{t('workspace.files.day.all')}</option>
					<option value="today">{t('workspace.files.day.today')}</option>
					<option value="yesterday">{t('workspace.files.day.yesterday')}</option>
					<option value={PICK_DAY}>{t('workspace.files.day.pick')}</option>
				</Select>
				{isChosenDay ? (
					<Input
						type="date"
						aria-label={t('workspace.files.day.pick')}
						value={day}
						max={localToday()}
						onChange={(event) => onChange({ fileDay: event.target.value || undefined })}
						className="h-9 w-auto"
					/>
				) : null}
			</div>
		</header>
	)
}

export const localToday = () => localDayKey(new Date())
