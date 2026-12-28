// A deliberately small XML reader for the VRT files a user points the import at.
// It reads elements, attributes, text, comments and CDATA, and refuses everything else
// (a DOCTYPE, an entity it does not know, a processing instruction, a namespace prefix,
// a stray `<`). What it returns is only ever used to write a new file: nothing it reads is
// handed to GDAL as it came.

export interface XmlElement {
	name: string
	attributes: Map<string, string>
	children: XmlElement[]
	// The element's own text, entities decoded, CDATA included.
	text: string
}

export class XmlRefused extends Error {}

const NAME = /^[A-Za-z_][A-Za-z0-9_.-]*/
const NAMED_ENTITIES: Record<string, string> = {
	lt: '<',
	gt: '>',
	amp: '&',
	quot: '"',
	apos: "'",
}

function decodeEntity(body: string): string {
	const named = NAMED_ENTITIES[body]
	if (named !== undefined) return named
	const numeric = /^#(?:x([0-9A-Fa-f]{1,6})|([0-9]{1,7}))$/.exec(body)
	const code = numeric
		? Number.parseInt(numeric[1] ?? numeric[2] ?? '', numeric[1] ? 16 : 10)
		: Number.NaN
	if (!Number.isInteger(code) || code <= 0 || code > 0x10ffff) {
		throw new XmlRefused(`entity &${body};`)
	}
	return String.fromCodePoint(code)
}

// Text between markup, or an attribute value: `<` is never allowed in it.
function decodeText(raw: string): string {
	if (raw.includes('<')) throw new XmlRefused('stray <')
	return raw.replace(/&([^;&\s]*);?/g, (whole, body: string) => {
		if (!whole.endsWith(';')) throw new XmlRefused('unterminated entity')
		return decodeEntity(body)
	})
}

class Reader {
	private at = 0
	constructor(private readonly text: string) {}

	private fail(what: string): never {
		throw new XmlRefused(`${what} at ${this.at}`)
	}

	private startsWith(token: string): boolean {
		return this.text.startsWith(token, this.at)
	}

	private skipSpace() {
		while (this.at < this.text.length && /\s/.test(this.text[this.at] ?? '')) this.at++
	}

	private until(token: string): string {
		const end = this.text.indexOf(token, this.at)
		if (end < 0) this.fail(`missing ${token}`)
		const value = this.text.slice(this.at, end)
		this.at = end + token.length
		return value
	}

	private readName(): string {
		const match = NAME.exec(this.text.slice(this.at, this.at + 256))
		if (!match) this.fail('expected a name')
		this.at += match[0].length
		return match[0]
	}

	// Comments are skipped; nothing else starting with `<!` or `<?` is read.
	private skipComments() {
		for (;;) {
			this.skipSpace()
			if (!this.startsWith('<!--')) return
			this.at += 4
			this.until('-->')
		}
	}

	document(): XmlElement {
		if (this.text.charCodeAt(0) === 0xfeff) this.at = 1
		if (this.startsWith('<?xml')) this.until('?>')
		this.skipComments()
		const root = this.element()
		this.skipComments()
		if (this.at !== this.text.length) this.fail('content after the root element')
		return root
	}

	private attributes(): { attributes: Map<string, string>; selfClosing: boolean } {
		const attributes = new Map<string, string>()
		for (;;) {
			this.skipSpace()
			if (this.startsWith('/>')) {
				this.at += 2
				return { attributes, selfClosing: true }
			}
			if (this.startsWith('>')) {
				this.at += 1
				return { attributes, selfClosing: false }
			}
			const name = this.readName()
			if (attributes.has(name)) this.fail(`duplicate attribute ${name}`)
			this.skipSpace()
			if (!this.startsWith('=')) this.fail('expected =')
			this.at += 1
			this.skipSpace()
			const quote = this.text[this.at]
			if (quote !== '"' && quote !== "'") this.fail('expected a quoted value')
			this.at += 1
			attributes.set(name, decodeText(this.until(quote)))
		}
	}

	private element(): XmlElement {
		if (!this.startsWith('<')) this.fail('expected an element')
		this.at += 1
		const name = this.readName()
		const { attributes, selfClosing } = this.attributes()
		const element: XmlElement = { name, attributes, children: [], text: '' }
		if (!selfClosing) this.content(element)
		return element
	}

	// What sits between an element's start and end tags.
	private content(element: XmlElement) {
		for (;;) {
			const next = this.text.indexOf('<', this.at)
			if (next < 0) this.fail(`unclosed ${element.name}`)
			element.text += decodeText(this.text.slice(this.at, next))
			this.at = next
			if (this.startsWith('</')) {
				this.at += 2
				if (this.readName() !== element.name) this.fail(`mismatched end of ${element.name}`)
				this.skipSpace()
				if (!this.startsWith('>')) this.fail('expected >')
				this.at += 1
				return
			}
			this.markup(element)
		}
	}

	private markup(element: XmlElement) {
		if (this.startsWith('<!--')) {
			this.at += 4
			this.until('-->')
		} else if (this.startsWith('<![CDATA[')) {
			this.at += 9
			element.text += this.until(']]>')
		} else if (this.startsWith('<!') || this.startsWith('<?')) {
			this.fail('declaration or processing instruction')
		} else {
			element.children.push(this.element())
		}
	}
}

export function parseStrictXml(text: string): XmlElement {
	return new Reader(text).document()
}

export function escapeXml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;')
}
