// The parts of « Importer des moyens » (import-assets-dialog.tsx): the file,
// the columns, the Types to choose and the preview.

import {
	ASSET_IMPORT_MAX_ROWS,
	type AssetImportColumns,
	type AssetImportField,
	type AssetImportLine,
	type AssetImportLineStatus,
	isAssetImportLineSelectable,
} from '@faufil/domain'
import { Download, Upload } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import {
	columnCount,
	columnLetter,
	importTemplateCsv,
	isLineTicked,
	tooManyImportLines,
} from '@/lib/asset-import-selection'
import { cn } from '@/lib/utils'

import { downloadBlob } from '../journal-export'

export const PREFIX = 'workspace.parametres.importAssets'
// An unchosen Type is absent from the choices; « Ne pas importer » is stored as null.
const UNCHOSEN = ''
const SKIP = '__skip__'

export function ImportFilePicker({
	fileName,
	onFile,
}: {
	fileName: string | null
	onFile: (file: File) => void
}) {
	const { t } = useTranslation()
	const [dragging, setDragging] = useState(false)
	const downloadTemplate = () => {
		const header = [t(`${PREFIX}.columnName`), t(`${PREFIX}.columnType`), t(`${PREFIX}.columnTeam`)]
		const examples = [
			t(`${PREFIX}.templateRow1`).split(';'),
			t(`${PREFIX}.templateRow2`).split(';'),
		]
		const csv = importTemplateCsv(header, examples)
		downloadBlob(t(`${PREFIX}.templateFileName`), new Blob([csv], { type: 'text/csv' }))
	}
	return (
		<div className="flex flex-col gap-2">
			<label
				className={cn(
					'flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-border px-4 py-6 text-sm text-muted-foreground',
					dragging && 'border-primary bg-accent',
				)}
				onDragOver={(event) => {
					event.preventDefault()
					setDragging(true)
				}}
				onDragLeave={() => setDragging(false)}
				onDrop={(event) => {
					event.preventDefault()
					setDragging(false)
					const file = event.dataTransfer.files[0]
					if (file) onFile(file)
				}}
			>
				<Upload className="size-5" />
				<span>{fileName ?? t(`${PREFIX}.drop`)}</span>
				<input
					type="file"
					className="sr-only"
					aria-label={t(`${PREFIX}.chooseFile`)}
					accept=".xlsx,.csv,.tsv,.txt,.xls"
					onChange={(event) => {
						const file = event.target.files?.[0]
						if (file) onFile(file)
						// The same file can be chosen again after an import.
						event.target.value = ''
					}}
				/>
			</label>
			<Button variant="link" size="sm" className="self-start px-0" onClick={downloadTemplate}>
				<Download />
				{t(`${PREFIX}.template`)}
			</Button>
		</div>
	)
}

export function ImportColumnsFields({
	rows,
	hasHeader,
	columns,
	onHasHeader,
	onColumns,
}: {
	rows: readonly (readonly string[])[]
	hasHeader: boolean
	columns: AssetImportColumns
	onHasHeader: (value: boolean) => void
	onColumns: (columns: AssetImportColumns) => void
}) {
	const { t } = useTranslation()
	const header = rows[0] ?? []
	const indexes = Array.from({ length: columnCount(rows) }, (_, index) => index)
	const labelOf = (index: number) => {
		const title = hasHeader ? (header[index] ?? '').trim() : ''
		return title === '' ? t(`${PREFIX}.columnLetter`, { letter: columnLetter(index) }) : title
	}
	const fields: [AssetImportField, string][] = [
		['name', t(`${PREFIX}.columnName`)],
		['type', t(`${PREFIX}.columnType`)],
		['team', t(`${PREFIX}.columnTeam`)],
	]
	return (
		<div className="flex flex-col gap-2">
			<div className="grid grid-cols-3 gap-2">
				{fields.map(([field, label]) => (
					<div key={field} className="flex flex-col gap-1">
						<Label htmlFor={`import-column-${field}`}>{label}</Label>
						<Select
							id={`import-column-${field}`}
							value={columns[field] ?? ''}
							onChange={(event) => {
								const value = event.target.value
								onColumns({ ...columns, [field]: value === '' ? null : Number(value) })
							}}
						>
							{field !== 'name' && <option value="">{t(`${PREFIX}.noColumn`)}</option>}
							{indexes.map((index) => (
								<option key={index} value={index}>
									{labelOf(index)}
								</option>
							))}
						</Select>
					</div>
				))}
			</div>
			<label className="flex items-center gap-2 text-sm">
				<input
					type="checkbox"
					checked={hasHeader}
					onChange={(event) => onHasHeader(event.target.checked)}
				/>
				{t(`${PREFIX}.hasHeader`)}
			</label>
		</div>
	)
}

export function ImportTypeChoices({
	toChoose,
	wholeFile,
	types,
	choices,
	onChoose,
}: {
	toChoose: ReadonlyMap<string, string>
	// No Type column: one choice for the whole file.
	wholeFile: boolean
	types: readonly { id: string; name: string }[]
	choices: ReadonlyMap<string, string | null>
	onChoose: (key: string, choice: string | null | undefined) => void
}) {
	const { t } = useTranslation()
	if (toChoose.size === 0) return null
	return (
		<div className="flex flex-col gap-2">
			{[...toChoose].map(([key, value], index) => {
				const choice = choices.get(key)
				const label = wholeFile
					? t(`${PREFIX}.wholeFileType`)
					: t(`${PREFIX}.typeFor`, { value: value === '' ? t(`${PREFIX}.emptyType`) : value })
				return (
					<div key={key} className="grid grid-cols-2 items-center gap-2">
						<Label htmlFor={`import-type-${index}`} className="truncate">
							{label}
						</Label>
						<Select
							id={`import-type-${index}`}
							value={choice === undefined ? UNCHOSEN : (choice ?? SKIP)}
							onChange={(event) => {
								const next = event.target.value
								onChoose(key, next === UNCHOSEN ? undefined : next === SKIP ? null : next)
							}}
						>
							<option value={UNCHOSEN}>{t(`${PREFIX}.chooseType`)}</option>
							{types.map((type) => (
								<option key={type.id} value={type.id}>
									{type.name}
								</option>
							))}
							<option value={SKIP}>{t(`${PREFIX}.skipType`)}</option>
						</Select>
					</div>
				)
			})}
		</div>
	)
}

const STATUS_KEYS: Record<Exclude<AssetImportLineStatus, 'ready'>, string> = {
	'already-present': 'statusAlreadyPresent',
	duplicate: 'statusDuplicate',
	'type-skipped': 'statusTypeSkipped',
	'empty-name': 'statusEmptyName',
	'name-too-long': 'statusNameTooLong',
	'type-to-choose': 'statusTypeToChoose',
}

export function ImportPreviewList({
	lines,
	flipped,
	typeNames,
	onToggle,
}: {
	lines: readonly AssetImportLine[]
	flipped: ReadonlySet<number>
	typeNames: ReadonlyMap<string, string>
	onToggle: (line: number) => void
}) {
	const { t } = useTranslation()
	if (tooManyImportLines(lines)) {
		return (
			<p role="alert" className="text-sm text-destructive">
				{t(`${PREFIX}.errors.tooLarge`, { max: ASSET_IMPORT_MAX_ROWS })}
			</p>
		)
	}
	return (
		<ul className="flex max-h-72 flex-col overflow-y-auto rounded-lg border border-border">
			{lines.map((line) => {
				const selectable = isAssetImportLineSelectable(line)
				const status = line.status === 'ready' ? null : STATUS_KEYS[line.status]
				return (
					<li key={line.line}>
						<label
							className={cn(
								'grid grid-cols-[1rem_3.5rem_2fr_1fr_1fr_auto] items-center gap-2 px-3 py-1.5 text-sm',
								selectable ? 'cursor-pointer hover:bg-accent' : 'text-muted-foreground',
							)}
						>
							<input
								type="checkbox"
								disabled={!selectable}
								checked={isLineTicked(line, flipped)}
								onChange={() => onToggle(line.line)}
							/>
							<span className="text-xs text-muted-foreground">
								{t(`${PREFIX}.line`, { line: line.line })}
							</span>
							<span className="truncate font-medium">{line.name}</span>
							<span className="truncate text-muted-foreground">
								{(line.assetTypeId && typeNames.get(line.assetTypeId)) ?? line.typeValue}
							</span>
							<span className="truncate text-muted-foreground">{line.teamName}</span>
							<span
								className={cn(
									'text-xs',
									!selectable && line.status !== 'type-skipped' && 'text-destructive',
								)}
							>
								{status && t(`${PREFIX}.${status}`)}
							</span>
						</label>
					</li>
				)
			})}
		</ul>
	)
}
