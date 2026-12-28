import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EN_DIR, FR_DIR, anchors, headings } from '../scripts/heading-ids'
import { ALL_VIDEOS, VIDEOS, videoApp } from '../src/videos'

// La page « En vidéo » montre toutes les vidéos de `static/videos/`, et rien d'autre.
// Elle les tire de `src/videos.ts` ; ce test tient la liste à jour avec les fichiers.

const STATIC = join(__dirname, '..', 'static', 'videos')

/** Les vidéos de `static/videos/`, en `app-…/nom`. */
function videoFiles(): string[] {
	return readdirSync(STATIC, { withFileTypes: true })
		.filter((dir) => dir.isDirectory())
		.flatMap((dir) =>
			readdirSync(join(STATIC, dir.name))
				.filter((name) => name.endsWith('.mp4'))
				.map((name) => `${dir.name}/${name.replace(/\.mp4$/, '')}`),
		)
		.sort()
}

/** Durée d'un MP4 en secondes, lue dans sa boîte `mvhd`. */
function mp4Seconds(path: string): number {
	const data = readFileSync(path)
	const at = data.indexOf('mvhd')
	if (at < 0) throw new Error(`pas de boîte mvhd dans ${path}`)
	const v1 = data[at + 4] === 1
	const scale = data.readUInt32BE(at + (v1 ? 24 : 16))
	const units = v1 ? Number(data.readBigUInt64BE(at + 28)) : data.readUInt32BE(at + 20)
	return units / scale
}

describe('vidéos de la doc', () => {
	it('chaque fichier de static/videos est dans src/videos.ts, et l’inverse', () => {
		expect(ALL_VIDEOS.map((v) => v.file).sort()).toEqual(videoFiles())
	})

	it('chaque vidéo est rangée avec son app', () => {
		expect(VIDEOS.coordination.every((v) => videoApp(v) === 'coordination')).toBe(true)
		expect(VIDEOS.terrain.every((v) => v.file.startsWith('app-terrain/'))).toBe(true)
	})

	it.each(ALL_VIDEOS.map((v) => [v.file, v] as const))(
		'%s : affiche, durée, textes',
		(file, video) => {
			expect(existsSync(join(STATIC, `${file}.jpg`))).toBe(true)
			expect(video.seconds).toBe(Math.floor(mp4Seconds(join(STATIC, `${file}.mp4`))))
			for (const text of [video.fr, video.en]) {
				expect(text.title.trim()).not.toBe('')
				expect(text.alt.trim()).not.toBe('')
			}
			expect(video.page).toMatch(/^\/[^#\s]+(#\S+)?$/)
		},
	)

	it.each([FR_DIR, EN_DIR])('la page de %s montre les deux listes', (dir) => {
		const page = readFileSync(join(dir, 'videos', 'index.mdx'), 'utf8')
		expect(page).toContain('<VideoList app="coordination" />')
		expect(page).toContain('<VideoList app="terrain" />')
		const targets = [...page.matchAll(/<VideoJump to="#([^"]+)"/g)].map((m) => m[1])
		expect(targets).toHaveLength(2)
		const ids = anchors(headings(page))
		expect(targets.filter((id) => !ids.includes(id))).toEqual([])
	})
})
