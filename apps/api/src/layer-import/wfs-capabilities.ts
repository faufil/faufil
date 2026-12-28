import type { LayerImportUrlSource } from '@faufil/domain'

// What a WFS GetCapabilities document says, read without an XML dependency:
// the layers (FeatureType), the version and the output formats of GetFeature. Servers
// differ a lot (WFS 1.0 lists formats as tags, 2.0 as ows:Value), so the reading is
// tolerant and only keeps what the import needs.

export type WfsVersion = NonNullable<LayerImportUrlSource['version']>

export interface WfsCapabilities {
	version: WfsVersion
	layers: { name: string; title: string; srs: number[] }[]
	outputFormats: string[]
}

// The parameters of a WFS request that Faufil sets itself: an address pasted with them has them replaced.
export const WFS_REQUEST_PARAMS = [
	'service',
	'request',
	'version',
	'typename',
	'typenames',
	'outputformat',
	'srsname',
]

const PREFIX = '(?:[\\w.-]+:)?'

function decode(text: string): string {
	return text
		.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&apos;/g, "'")
		.replace(/&amp;/g, '&')
		.trim()
}

function elementText(block: string, tag: string): string | null {
	const match = new RegExp(`<${PREFIX}${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${PREFIX}${tag}>`).exec(
		block,
	)
	return match?.[1] === undefined ? null : decode(match[1])
}

function elementBlocks(text: string, tag: string): string[] {
	const pattern = new RegExp(`<${PREFIX}${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${PREFIX}${tag}>`, 'g')
	return [...text.matchAll(pattern)].map((match) => match[1] ?? '')
}

function readVersion(text: string): WfsVersion {
	const root = /<(?:[\w.-]+:)?WFS_Capabilities\b[^>]*>/.exec(text)?.[0] ?? ''
	const version = /\bversion\s*=\s*["']([\d.]+)["']/.exec(root)?.[1]
	return version === '1.0.0' || version === '1.1.0' ? version : '2.0.0'
}

// The values a GetFeature outputFormat parameter allows (1.1 and 2.0), or the tags of
// ResultFormat (1.0: <GML2/>, <SHAPE/>).
function readOutputFormats(text: string): string[] {
	const formats: string[] = []
	const operations = [
		...text.matchAll(
			new RegExp(
				`<${PREFIX}Operation\\s[^>]*name\\s*=\\s*["']GetFeature["'][^>]*>([\\s\\S]*?)</${PREFIX}Operation>`,
				'g',
			),
		),
	]
	for (const operation of operations) {
		const parameters = [
			...(operation[1] ?? '').matchAll(
				new RegExp(
					`<${PREFIX}Parameter\\s[^>]*name\\s*=\\s*["']outputFormat["'][^>]*>([\\s\\S]*?)</${PREFIX}Parameter>`,
					'gi',
				),
			),
		]
		for (const parameter of parameters) {
			for (const value of elementBlocks(parameter[1] ?? '', 'Value')) formats.push(decode(value))
		}
	}
	// WFS 1.0: <GetFeature><ResultFormat><GML2/><SHAPE/></ResultFormat>.
	const getFeature = /<GetFeature\b[^>]*>([\s\S]*?)<\/GetFeature>/.exec(text)?.[1]
	const result = getFeature ? elementText(getFeature, 'ResultFormat') : null
	if (result !== null) {
		for (const tag of result.matchAll(/<([A-Za-z][\w.-]*)\s*\/?>/g)) {
			if (tag[1]) formats.push(tag[1])
		}
	}
	return [...new Set(formats.filter((format) => format !== ''))]
}

function readLayers(text: string): WfsCapabilities['layers'] {
	const layers: WfsCapabilities['layers'] = []
	for (const block of elementBlocks(text, 'FeatureType')) {
		const name = elementText(block, 'Name')
		if (!name) continue
		const srs = [...block.matchAll(/EPSG:+(\d+)/gi)].map((match) => Number(match[1]))
		layers.push({ name, title: elementText(block, 'Title') || name, srs })
	}
	return layers
}

// null when the document is not a WFS capabilities one (an exception, a web page...).
export function parseWfsCapabilities(text: string): WfsCapabilities | null {
	if (!new RegExp(`<${PREFIX}WFS_Capabilities\\b`).test(text)) return null
	return {
		version: readVersion(text),
		layers: readLayers(text),
		outputFormats: readOutputFormats(text),
	}
}

const JSON_FORMAT = /json/i
const GML_FORMAT = /gml/i

// How a layer is asked for: GeoJSON when announced, else GML. null = nothing we read.
// A server that lists no format at all keeps the former behaviour (GeoJSON) except
// WFS 1.0, whose only format is GML2.
export function chooseWfsOutput(capabilities: WfsCapabilities): { outputFormat: string } | null {
	const { version, outputFormats } = capabilities
	if (outputFormats.length === 0)
		return { outputFormat: version === '1.0.0' ? 'GML2' : 'application/json' }
	const json = outputFormats.find((format) => JSON_FORMAT.test(format))
	if (json && version !== '1.0.0') return { outputFormat: json }
	const gml = outputFormats.find((format) => GML_FORMAT.test(format))
	if (gml) {
		// Simple GML 2 first when offered: no schema to resolve, the reading is the same.
		const simple = outputFormats.find((format) => /gml2|gml\/2|gml\s*2/i.test(format))
		return { outputFormat: simple ?? gml }
	}
	return null
}

export function isJsonOutput(outputFormat: string | undefined): boolean {
	return outputFormat === undefined || JSON_FORMAT.test(outputFormat)
}
