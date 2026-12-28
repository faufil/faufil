// « Importer des moyens » depuis un fichier CSV ou Excel. Le fichier est lu
// dans le navigateur (lib/spreadsheet-import) ; seules les lignes cochées partent au
// serveur (assetCopy.createMany). Les règles de chaque ligne : @faufil/domain.

import {
	ASSET_IMPORT_MAX_ROWS,
	type AssetImportColumns,
	assetImportTypesToChoose,
	buildAssetImportPreview,
} from '@faufil/domain'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import {
	flipLine,
	initialImportColumns,
	rowsToImport,
	tooManyImportLines,
} from '@/lib/asset-import-selection'
import {
	type SpreadsheetContent,
	type SpreadsheetReadError,
	SpreadsheetReadFailure,
	readSpreadsheetFile,
} from '@/lib/spreadsheet-import/read-spreadsheet-file'
import { useTRPC } from '@/lib/trpc'

import {
	ImportColumnsFields,
	ImportFilePicker,
	ImportPreviewList,
	ImportTypeChoices,
	PREFIX,
} from './import-assets-fields'
import type { ReuseAssetsOrganization } from './reuse-assets-dialog'

const ERROR_KEYS: Record<SpreadsheetReadError, string> = {
	'too-large': 'tooLarge',
	'too-many-rows': 'tooLarge',
	'legacy-xls': 'legacyXls',
	unsupported: 'unsupported',
	unreadable: 'unreadable',
	timeout: 'timeout',
}

interface LoadedFile {
	file: File
	content: SpreadsheetContent
}

export function ImportAssetsDialog({
	operationId,
	organizations,
	onClose,
}: {
	operationId: string
	organizations: ReuseAssetsOrganization[]
	onClose: () => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [organizationId, setOrganizationId] = useState(organizations[0]?.id ?? '')
	const [loaded, setLoaded] = useState<LoadedFile | null>(null)
	const [fileName, setFileName] = useState<string | null>(null)
	const [readError, setReadError] = useState<SpreadsheetReadError | null>(null)
	const [reading, setReading] = useState(false)
	const [hasHeader, setHasHeader] = useState(true)
	const [columns, setColumns] = useState<AssetImportColumns>({ name: 0, type: null, team: null })
	const [typeChoices, setTypeChoices] = useState<ReadonlyMap<string, string | null>>(new Map())
	const [flipped, setFlipped] = useState<ReadonlySet<number>>(new Set())
	// Only the last file or sheet asked for may fill the window.
	const readToken = useRef(0)

	const { data: assetTypes = [] } = useQuery(trpc.assetType.list.queryOptions({ operationId }))
	const { data: assets = [] } = useQuery(trpc.asset.list.queryOptions({ operationId }))

	const load = async (file: File, sheet?: string) => {
		const token = ++readToken.current
		setFileName(file.name)
		setReading(true)
		setReadError(null)
		try {
			const content = await readSpreadsheetFile(file, { sheet })
			if (token !== readToken.current) return
			setLoaded({ file, content })
			setFlipped(new Set())
			if (sheet === undefined) {
				setHasHeader(true)
				setTypeChoices(new Map())
			}
			setColumns(initialImportColumns(content.rows))
		} catch (error) {
			if (token !== readToken.current) return
			setLoaded(null)
			setReadError(error instanceof SpreadsheetReadFailure ? error.reason : 'unreadable')
		} finally {
			if (token === readToken.current) setReading(false)
		}
	}

	const types = assetTypes.map(({ id, name }) => ({ id, name }))
	const rows = loaded?.content.rows ?? []
	const toChoose = loaded
		? assetImportTypesToChoose({ rows, hasHeader, columns, types })
		: new Map<string, string>()
	const lines = loaded
		? buildAssetImportPreview({
				rows,
				hasHeader,
				columns,
				types,
				typeChoices,
				existingNames: assets
					.filter((asset) => asset.organizationId === organizationId)
					.map((asset) => asset.name),
			})
		: []
	const toImport = tooManyImportLines(lines) ? [] : rowsToImport(lines, flipped)

	const createMany = useMutation(
		trpc.assetCopy.createMany.mutationOptions({
			onSuccess: ({ imported }) => {
				for (const key of [
					trpc.asset.list.queryKey({ operationId }),
					trpc.team.list.queryKey({ operationId }),
					trpc.assetCopy.pathKey(),
				]) {
					queryClient.invalidateQueries({ queryKey: key })
				}
				const ignored = lines.length - imported
				const parts = [t(`${PREFIX}.imported`, { count: imported })]
				if (ignored > 0) parts.push(t(`${PREFIX}.ignored`, { count: ignored }))
				toast.success(`${parts.join(', ')}.`)
				onClose()
			},
			onError: () => toast.error(t(`${PREFIX}.failed`)),
		}),
	)

	return (
		<Dialog open onOpenChange={(next) => !next && onClose()}>
			<DialogContent className="sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>{t(`${PREFIX}.title`)}</DialogTitle>
				</DialogHeader>
				<div className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto">
					{organizations.length > 1 && (
						<div className="flex flex-col gap-1.5">
							<Label htmlFor="import-assets-organization">{t(`${PREFIX}.organization`)}</Label>
							<Select
								id="import-assets-organization"
								value={organizationId}
								onChange={(event) => {
									// « Déjà présent » depends on the Organization: ticks start over.
									setOrganizationId(event.target.value)
									setFlipped(new Set())
								}}
							>
								{organizations.map((organization) => (
									<option key={organization.id} value={organization.id}>
										{organization.name}
									</option>
								))}
							</Select>
						</div>
					)}
					<ImportFilePicker fileName={fileName} onFile={(file) => void load(file)} />
					{reading && <p className="text-sm text-muted-foreground">{t(`${PREFIX}.reading`)}</p>}
					{readError && (
						<p role="alert" className="text-sm text-destructive">
							{t(`${PREFIX}.errors.${ERROR_KEYS[readError]}`, { max: ASSET_IMPORT_MAX_ROWS })}
						</p>
					)}
					{loaded && loaded.content.sheetNames.length > 1 && (
						<div className="flex flex-col gap-1.5">
							<Label htmlFor="import-assets-sheet">{t(`${PREFIX}.sheet`)}</Label>
							<Select
								id="import-assets-sheet"
								value={loaded.content.sheet}
								onChange={(event) => void load(loaded.file, event.target.value)}
							>
								{loaded.content.sheetNames.map((sheet) => (
									<option key={sheet} value={sheet}>
										{sheet}
									</option>
								))}
							</Select>
						</div>
					)}
					{loaded && (
						<>
							<ImportColumnsFields
								rows={rows}
								hasHeader={hasHeader}
								columns={columns}
								onHasHeader={(value) => {
									setHasHeader(value)
									setFlipped(new Set())
								}}
								onColumns={(next) => {
									setColumns(next)
									setFlipped(new Set())
								}}
							/>
							<ImportTypeChoices
								toChoose={toChoose}
								wholeFile={columns.type === null}
								types={types}
								choices={typeChoices}
								onChoose={(key, choice) => {
									const next = new Map(typeChoices)
									if (choice === undefined) next.delete(key)
									else next.set(key, choice)
									setTypeChoices(next)
									setFlipped(new Set())
								}}
							/>
							<ImportPreviewList
								lines={lines}
								flipped={flipped}
								typeNames={new Map(types.map((type) => [type.id, type.name]))}
								onToggle={(line) => setFlipped(flipLine(flipped, line))}
							/>
						</>
					)}
				</div>
				<DialogFooter>
					<Button variant="outline" onClick={onClose}>
						{t('common.cancel')}
					</Button>
					<Button
						disabled={createMany.isPending || reading || toImport.length === 0}
						onClick={() => createMany.mutate({ operationId, organizationId, rows: toImport })}
					>
						{t(`${PREFIX}.import`, { count: toImport.length })}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
