import type { Plugin } from '@docusaurus/types'
import { DOC_MODE_HEAD_SCRIPT } from '../doc-mode'

// Le mode Cloud ou Auto-hébergement posé sur `<html>` avant l'affichage, comme le thème sombre
// (src/doc-mode.ts). Le CSS qui en dépend est dans src/css/doc-mode.css.
export default function docModePlugin(): Plugin {
	return {
		name: 'faufil-doc-mode',
		injectHtmlTags: () => ({ headTags: [{ tagName: 'script', innerHTML: DOC_MODE_HEAD_SCRIPT }] }),
	}
}
