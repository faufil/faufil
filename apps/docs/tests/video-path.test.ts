import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { videoPath } from '../src/video-path'
import { ALL_VIDEOS } from '../src/videos'

// Les pages anglaises montrent la version de `static/videos/<app>/en/` quand elle existe.

const STATIC = join(__dirname, '..', 'static', 'videos')

/** Les vidéos anglaises de `static/videos/<app>/en/`, en `app-…/nom`. */
function englishFiles(): string[] {
	return readdirSync(STATIC, { withFileTypes: true })
		.filter((dir) => dir.isDirectory() && existsSync(join(STATIC, dir.name, 'en')))
		.flatMap((dir) =>
			readdirSync(join(STATIC, dir.name, 'en'))
				.filter((name) => name.endsWith('.mp4'))
				.map((name) => `${dir.name}/${name.replace(/\.mp4$/, '')}`),
		)
		.sort()
}

describe('vidéos anglaises', () => {
	it('« english » suit les fichiers de static/videos/<app>/en', () => {
		const english = ALL_VIDEOS.filter((v) => v.english).map((v) => v.file)
		expect(english.sort()).toEqual(englishFiles())
	})

	it('chaque vidéo a son fichier et son affiche dans les deux langues', () => {
		for (const video of ALL_VIDEOS) {
			expect(videoPath(video, 'fr')).toBe(video.file)
			const en = videoPath(video, 'en')
			expect({ en, mp4: existsSync(join(STATIC, `${en}.mp4`)) }).toEqual({ en, mp4: true })
			expect({ en, jpg: existsSync(join(STATIC, `${en}.jpg`)) }).toEqual({ en, jpg: true })
		}
	})
})
