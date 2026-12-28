import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Les champs `icon` et `description` de l'en-tête d'une page. Le menu lit
// `icon` ; l'aide livrée dans l'App Terrain lira les deux.

export const DOCS_DIR = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'docs')

/** Valeur d'un champ simple de l'en-tête (`clé: valeur` sur une ligne), sinon `undefined`. */
export function frontMatterField(source: string, key: string): string | undefined {
	const head = source.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? ''
	return head.match(new RegExp(`^${key}:[ \\t]*(.+?)[ \\t]*$`, 'm'))?.[1]
}

/** Fichier d'une page à partir de son id Docusaurus (`securite/sos`), s'il existe. */
export function pageFile(id: string, dir = DOCS_DIR): string | undefined {
	return ['.md', '.mdx'].map((ext) => join(dir, `${id}${ext}`)).find((path) => existsSync(path))
}

/** Icône d'une page, lue dans son fichier français. */
export function pageIcon(id: string): string | undefined {
	const file = pageFile(id)
	return file ? frontMatterField(readFileSync(file, 'utf8'), 'icon') : undefined
}
