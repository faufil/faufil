import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { cn } from '@/lib/utils'

import type { AssetRow } from '../dialogs'
import { EmptyFiles, FilesPanel, useLoadMoreWhenVisible } from '../files-panel'
import { KINDS, PICK_DAY, localToday } from '../files-panel-header'
import {
	type FilesSearch,
	type FilesTotals,
	type MessageFileRow,
	groupFilesByDay,
	viewerMessages,
} from '../files-tab-helpers'
import { formatFileSize } from '../message-attachments'
import { MessageFilesProvider } from '../message-files-provider'
import { toThreadTarget } from '../pending-thread'
import { useMessageFiles } from '../use-message-files'
import { PhoneFilesDay } from './phone-files-day'
import { useWorkspaceLayout } from './phone-layout'

/** The Fichiers panel of the layout: a component of its own on a phone. */
export function useFilesPanel(): typeof FilesPanel {
	return useWorkspaceLayout() === 'phone' ? PhoneFilesPanel : FilesPanel
}

// The Fichiers tab on a phone, over the whole screen: the same files and
// filters as the desktop's, the filters on one line that scrolls sideways.
export function PhoneFilesPanel(props: Parameters<typeof FilesPanel>[0]) {
	const { t } = useTranslation()
	const { operationId, search, assets } = props
	const { query, files, totals, refresh } = useMessageFiles(operationId, search)
	const days = useMemo(() => groupFilesByDay(files), [files])
	const messages = useMemo(() => viewerMessages(files), [files])
	const sentinel = useLoadMoreWhenVisible(query.hasNextPage && !query.isFetchingNextPage, () => {
		void query.fetchNextPage()
	})
	const showMessage = (file: MessageFileRow) =>
		props.onOpenMessage(toThreadTarget(file), file.messageId)

	return (
		<div className="flex h-full min-w-0 flex-col">
			<FiltersHeader
				search={search}
				totals={totals}
				assets={assets}
				onChange={props.onSearchChange}
			/>
			<p className="sr-only" aria-live="polite">
				{totals ? t('workspace.files.count', { count: totals[search.files ?? 'all'].count }) : ''}
			</p>
			{query.isSuccess && files.length === 0 ? (
				<EmptyFiles filtered={Boolean(search.files || search.fileAsset || search.fileDay)} />
			) : (
				<MessageFilesProvider
					messages={messages}
					assets={assets}
					canRemove={props.canRemove}
					onRemoved={refresh}
				>
					<div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-2 pb-6">
						{days.map((day) => (
							<PhoneFilesDay key={day.key} day={day} onShowMessage={showMessage} />
						))}
						<div ref={sentinel} aria-hidden />
					</div>
				</MessageFilesProvider>
			)}
		</div>
	)
}

function FiltersHeader({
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
	const kind = search.files ?? 'all'
	const shown = totals?.[kind]
	const day = search.fileDay
	const isChosenDay = day !== undefined && day !== 'today' && day !== 'yesterday'
	const control = 'h-11 w-auto shrink-0 text-base'
	return (
		<header className="flex shrink-0 flex-col gap-2 border-b pt-3 pb-3">
			<div className="flex items-baseline gap-2 px-4">
				<h2 className="text-xl font-semibold">{t('workspace.tabs.files')}</h2>
				{shown && (
					<span className="text-sm text-muted-foreground">
						{formatFileSize(shown.size, i18n.language || 'en')}
					</span>
				)}
			</div>
			<div className="flex gap-2 overflow-x-auto px-4" data-testid="phone-files-filters">
				{KINDS.map((option) => (
					<button
						key={option.kind}
						type="button"
						aria-pressed={kind === option.kind}
						onClick={() => onChange({ files: option.value })}
						className={cn(
							'h-11 shrink-0 rounded-full border px-4 text-base whitespace-nowrap',
							kind === option.kind
								? 'border-primary bg-primary text-primary-foreground'
								: 'bg-background',
						)}
					>
						{t(option.label)} {totals?.[option.kind].count ?? ''}
					</button>
				))}
				<Select
					aria-label={t('workspace.files.assetFilter')}
					value={search.fileAsset ?? ''}
					onChange={(event) => onChange({ fileAsset: event.target.value || undefined })}
					className={control}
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
					className={control}
				>
					<option value="">{t('workspace.files.day.all')}</option>
					<option value="today">{t('workspace.files.day.today')}</option>
					<option value="yesterday">{t('workspace.files.day.yesterday')}</option>
					<option value={PICK_DAY}>{t('workspace.files.day.pick')}</option>
				</Select>
				{isChosenDay && (
					<Input
						type="date"
						aria-label={t('workspace.files.day.pick')}
						value={day}
						max={localToday()}
						onChange={(event) => onChange({ fileDay: event.target.value || undefined })}
						className={control}
					/>
				)}
			</div>
		</header>
	)
}
