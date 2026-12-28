import { readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { MdNode } from './mdast'

// Un bloc de code vide qui porte `file=<chemin depuis la racine du dépôt>` reçoit le
// contenu du fichier au build. L'exemple de la doc est ainsi le fichier que la CI lance, jamais
// une copie. Un bloc qui a déjà du texte est refusé : ce serait une copie.
type CodeNode = MdNode & { meta?: string | null }

const FILE_META = /(?:^|\s)file=(\S+)/
const REPO_ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..', '..', '..')

function readRepoFile(path: string): string {
	if (path.split('/').includes('..')) throw new Error(`chemin refusé : ${path}`)
	return readFileSync(join(REPO_ROOT, path), 'utf8')
}

export function transformCodeFiles(tree: MdNode, where: string, read = readRepoFile): void {
	for (const node of (tree.children ?? []) as CodeNode[]) {
		if (node.type !== 'code') {
			transformCodeFiles(node, where, read)
			continue
		}
		const path = FILE_META.exec(node.meta ?? '')?.[1]
		if (!path) continue
		if (node.value?.trim()) throw new Error(`${where} : le bloc de ${path} doit rester vide`)
		node.value = read(path).replace(/\n$/, '')
		node.meta = `title="${basename(path)}"`
	}
}
