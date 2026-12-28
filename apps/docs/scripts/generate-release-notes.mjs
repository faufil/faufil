#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// Source unique, volontairement non paramétrable : ce générateur ne lit
// jamais docs/changelog/dev.md (journal d'ingénierie interne — PR, budgets, incidents),
// qui ne doit jamais atteindre le site public. `user.md` est le seul chemin d'entrée.
export const SOURCE_RELATIVE_PATH = '../../../docs/changelog/user.md'
export const OUTPUT_RELATIVE_PATH = '../docs/ressources/notes-de-version.md'

const scriptDir = dirname(fileURLToPath(import.meta.url))

// La page produite ne porte plus aucune trace de sa fabrication : ni
// encart, ni commentaire, ni mention d'outil. Le rappel qu'il ne faut pas éditer
// docs/ressources/notes-de-version.md directement — toute modification serait écrasée
// au prochain build — vit ici, pas dans la page.
export function generateReleaseNotesMarkdown(userChangelogContent) {
	return `---
sidebar_position: 4
title: Release notes
icon: scroll-text
description: What changed in Faufil, by date.
---

${userChangelogContent}`
}

function main() {
	const sourcePath = resolve(scriptDir, SOURCE_RELATIVE_PATH)
	const outputPath = resolve(scriptDir, OUTPUT_RELATIVE_PATH)
	const userChangelogContent = readFileSync(sourcePath, 'utf-8')
	writeFileSync(outputPath, generateReleaseNotesMarkdown(userChangelogContent))
}

if (import.meta.url === `file://${process.argv[1]}`) {
	main()
}
