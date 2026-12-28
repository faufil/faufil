import useDocusaurusContext from '@docusaurus/useDocusaurusContext'
import { videoPath } from '../video-path'
import type { DocVideo } from '../videos'

/** La vidéo et son affiche, dans la langue de la page. */
export function useVideoSources(video: DocVideo): { src: string; poster: string } {
	const path = videoPath(video, useDocusaurusContext().i18n.currentLocale)
	return { src: `/videos/${path}.mp4`, poster: `/videos/${path}.jpg` }
}
