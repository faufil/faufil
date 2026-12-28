// A source's attribution is HTML (`<a href="https://openfreemap.org"
// target="_blank">OpenFreeMap</a>`), and a Calque's can be typed by a person or
// come from an external server. We never inject it: it is parsed into an inert
// document (DOMParser runs no script and loads nothing) and reduced to text
// runs and http(s) links, which the caller renders as React nodes.
export type AttributionSegment = { text: string; href?: string }

const DROPPED_TAGS = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT'])

function safeHttpUrl(raw: string | null): string | undefined {
	if (!raw) return undefined
	try {
		const url = new URL(raw.trim())
		return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : undefined
	} catch {
		return undefined
	}
}

function pushText(node: Node, href: string | undefined, out: AttributionSegment[]): void {
	const text = node.textContent ?? ''
	if (text) out.push(href ? { text, href } : { text })
}

function collectElement(element: Element, href: string | undefined, out: AttributionSegment[]) {
	const tag = element.tagName.toUpperCase()
	if (DROPPED_TAGS.has(tag)) return
	const linkHref = tag === 'A' ? safeHttpUrl(element.getAttribute('href')) : undefined
	collectSegments(element, linkHref ?? href, out)
}

function collectSegments(node: Node, href: string | undefined, out: AttributionSegment[]): void {
	for (const child of Array.from(node.childNodes)) {
		if (child.nodeType === 3) pushText(child, href, out)
		else if (child.nodeType === 1) collectElement(child as Element, href, out)
	}
}

export function parseAttributionHtml(html: string): AttributionSegment[] {
	if (!html) return []
	const doc = new DOMParser().parseFromString(html, 'text/html')
	const segments: AttributionSegment[] = []
	collectSegments(doc.body, undefined, segments)
	return segments
}

// Basemap first, then active Calques, each attribution parsed to
// safe segments and the entries separated by the design's middle dot.
export function buildAttributionSegments(
	basemapAttributions: string[],
	activeLayerAttributions: string[],
): AttributionSegment[] {
	const out: AttributionSegment[] = []
	for (const attribution of [...basemapAttributions, ...activeLayerAttributions]) {
		const parsed = parseAttributionHtml(attribution)
		if (parsed.length === 0) continue
		if (out.length > 0) out.push({ text: ' · ' })
		out.push(...parsed)
	}
	return out
}

export function attributionPlainText(segments: AttributionSegment[]): string {
	return segments.map((segment) => segment.text).join('')
}
