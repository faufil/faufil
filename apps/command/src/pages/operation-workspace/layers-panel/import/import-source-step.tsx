import type { LayerImportUrlSource } from '@faufil/domain'
import { UploadCloud } from 'lucide-react'
import { type RefObject, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'

import { useAddressInspection } from './use-address-inspection'
import { WfsLayerPicker } from './wfs-layer-picker'

const ADDRESS_FORMATS = [
	'geojson',
	'wfs',
	'overpass',
	'arcgis',
	'vrt',
	'gpx',
	'geopackage',
	'archive',
] as const

// Step 1 — drop a file (GeoJSON, KML, GPX, GeoPackage, zipped shapefile, PNG or JPG),
// or paste the address of a source.
export function ImportSourceStep({
	operationId,
	fileInputRef,
	initialAddress,
	busy,
	onFile,
	onAddress,
}: {
	operationId: string
	fileInputRef: RefObject<HTMLInputElement | null>
	initialAddress: LayerImportUrlSource | null
	busy: boolean
	onFile: (file: File) => void
	onAddress: (source: LayerImportUrlSource) => void
}) {
	const { t } = useTranslation()
	const prefix = 'workspace.layersPanel.importWizard.source'
	const [url, setUrl] = useState(initialAddress?.url ?? '')
	const [format, setFormat] = useState<(typeof ADDRESS_FORMATS)[number]>(
		(initialAddress?.format as (typeof ADDRESS_FORMATS)[number] | undefined) ?? 'geojson',
	)
	const [typeName, setTypeName] = useState(initialAddress?.typeName ?? '')
	const [query, setQuery] = useState(initialAddress?.query ?? '')
	const complete =
		url.trim() !== '' &&
		(format !== 'wfs' || typeName.trim() !== '') &&
		(format !== 'overpass' || query.trim() !== '')

	const { layers, inspecting, inspect, edited } = useAddressInspection({
		operationId,
		initialUrl: initialAddress?.url ?? '',
		onResult: (result) => {
			if (result.format) setFormat(result.format)
			const only = result.layers.length === 1 ? result.layers[0] : undefined
			setTypeName((current) =>
				only ? only.name : result.layers.some((layer) => layer.name === current) ? current : '',
			)
		},
	})

	function submitAddress() {
		onAddress({
			url: url.trim(),
			format,
			...(format === 'wfs' ? { typeName: typeName.trim() } : {}),
			...(format === 'overpass' ? { query: query.trim() } : {}),
		})
	}

	return (
		<div className="flex flex-col gap-4">
			<button
				type="button"
				disabled={busy}
				onClick={() => fileInputRef.current?.click()}
				onDragOver={(event) => event.preventDefault()}
				onDrop={(event) => {
					event.preventDefault()
					const file = event.dataTransfer.files[0]
					if (file) onFile(file)
				}}
				className="flex flex-col items-center gap-2 rounded-xl border-2 border-dashed p-8 text-center hover:bg-accent/40 disabled:opacity-60"
			>
				<UploadCloud className="size-8 text-muted-foreground" />
				<p className="font-medium">{t(`${prefix}.dropTitle`)}</p>
				<p className="text-sm text-muted-foreground">{t(`${prefix}.dropFormats`)}</p>
			</button>
			<input
				ref={fileInputRef}
				type="file"
				data-testid="layer-import-file"
				accept=".geojson,.json,.kml,.gpx,.gpkg,.zip,.png,.jpg,.jpeg"
				className="hidden"
				onChange={(event) => {
					const file = event.target.files?.[0]
					event.target.value = ''
					if (file) onFile(file)
				}}
			/>

			<div className="flex items-center gap-3 text-xs text-muted-foreground">
				<span className="h-px flex-1 bg-border" />
				{t(`${prefix}.or`)}
				<span className="h-px flex-1 bg-border" />
			</div>

			<form
				className="flex flex-col gap-3"
				onSubmit={(event) => {
					event.preventDefault()
					if (complete && !busy) submitAddress()
				}}
			>
				<div className="grid grid-cols-[1fr_9rem] gap-2">
					<FormField id="layer-import-url" label={t(`${prefix}.addressLabel`)}>
						<Input
							id="layer-import-url"
							value={url}
							placeholder="https://…"
							aria-busy={inspecting}
							onChange={(event) => {
								setUrl(event.target.value)
								edited(event.target.value)
							}}
							onPaste={(event) => {
								// Into an empty field the text is the address; into a filled one, blur reads the whole.
								if (url.trim() === '') void inspect(event.clipboardData.getData('text'))
							}}
							onBlur={(event) => void inspect(event.target.value)}
						/>
						{inspecting && (
							<output className="text-xs text-muted-foreground">{t(`${prefix}.inspecting`)}</output>
						)}
					</FormField>
					<FormField id="layer-import-format" label={t(`${prefix}.formatLabel`)}>
						<Select
							id="layer-import-format"
							value={format}
							onChange={(event) =>
								setFormat(event.target.value as (typeof ADDRESS_FORMATS)[number])
							}
						>
							{ADDRESS_FORMATS.map((option) => (
								<option key={option} value={option}>
									{t(`${prefix}.formats.${option}`)}
								</option>
							))}
						</Select>
					</FormField>
				</div>
				{format === 'wfs' && (
					<WfsLayerPicker
						id="layer-import-typename"
						layers={layers}
						value={typeName}
						onChange={setTypeName}
					/>
				)}
				{format === 'overpass' && (
					<FormField id="layer-import-query" label={t(`${prefix}.queryLabel`)}>
						<Textarea
							id="layer-import-query"
							rows={3}
							value={query}
							onChange={(event) => setQuery(event.target.value)}
						/>
					</FormField>
				)}
				<div className="flex justify-end">
					<Button type="submit" disabled={!complete || busy}>
						{t(`${prefix}.readAddress`)}
					</Button>
				</div>
			</form>
		</div>
	)
}
