import type { DocVideo } from './videos'

/** Le chemin d'une vidéo sous `static/videos/`, sans extension, dans la langue de la page. */
export function videoPath(video: DocVideo, locale: string): string {
	if (locale !== 'en' || !video.english) return video.file
	const [app, name] = video.file.split('/')
	return `${app}/en/${name}`
}
