import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { transformCallouts } from './callouts'
import { transformCodeFiles } from './code-files'
import { transformGestures } from './gestures'
import type { MdNode } from './mdast'
import { transformMedia } from './media'
import { transformHeadingPastilles, transformInlinePastilles } from './pastilles'
import { transformProblems } from './problems'
import { transformQuestions } from './questions'

// Modèle de page, avant Docusaurus : une image avant un lien.
export type PageModelOptions = { staticDir: string }
type PageFile = { path?: string; data?: { frontMatter?: Record<string, unknown> } }
const STATIC_DIR = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..', 'static')

export default function pageModel({ staticDir }: PageModelOptions = { staticDir: STATIC_DIR }) {
	const exists = (publicPath: string) => existsSync(join(staticDir, publicPath))
	return (tree: MdNode, file: PageFile) => {
		const where = file.path ?? 'page'
		transformHeadingPastilles(tree, where)
		if (file.data?.frontMatter?.gestes === true) transformGestures(tree, where)
		try {
			transformMedia(tree, exists)
		} catch (error) {
			throw new Error(`${where} : ${(error as Error).message}`)
		}
		transformCodeFiles(tree, where)
		transformCallouts(tree, where)
		transformProblems(tree, { where })
		transformQuestions(tree, file.data?.frontMatter?.questions)
		transformInlinePastilles(tree, where)
	}
}
