import Link from '@docusaurus/Link'
import useBaseUrl from '@docusaurus/useBaseUrl'
import useDocusaurusContext from '@docusaurus/useDocusaurusContext'
import clsx from 'clsx'
import type { ReactNode } from 'react'
import {
	type DocVideo,
	VIDEOS,
	type VideoApp,
	type VideoText,
	videoApp,
	videoByFile,
} from '../videos'
import DocMedia from './DocMedia'
import Icon from './Icon'
import { samePage } from './same-page'
import { usePageMeta } from './use-page-meta'
import '../css/videos.css'
import { useSections } from './use-sections'
import { useVideoSources } from './use-video-sources'

// Page « En vidéo » (maquette docs/design-refs/1925-refonte-doc, capture 07). Les vidéos
// et leurs textes viennent de `src/videos.ts`.

/** Le titre et la description d'une vidéo, dans la langue de la page. */
export function useVideoText(video: DocVideo): VideoText {
	const { currentLocale } = useDocusaurusContext().i18n
	return currentLocale === 'en' ? video.en : video.fr
}

/** Le titre de la rubrique du menu qui contient la page de la vidéo. */
function useSectionTitle(page: string): string | undefined {
	const permalink = useBaseUrl(page.split('#')[0])
	const section = useSections().find((s) => s.pages.some((p) => samePage(p, permalink)))
	return usePageMeta(section?.permalink ?? '')?.title
}

/** Le lecteur d'une vidéo : dans un téléphone pour l'App Terrain, un cadre d'écran sinon. */
export function VideoPlayer({ video }: { video: DocVideo }): ReactNode {
	const { alt } = useVideoText(video)
	return (
		<DocMedia
			kind="video"
			frame={videoApp(video) === 'terrain' ? 'phone' : 'screen'}
			{...useVideoSources(video)}
			alt={alt}
		/>
	)
}

function VideoCard({ video }: { video: DocVideo }): ReactNode {
	const { title } = useVideoText(video)
	const section = useSectionTitle(video.page)
	return (
		<div className="video-card">
			<VideoPlayer video={video} />
			<Link className="video-card__title" to={video.page}>
				{title}
			</Link>
			<p className="video-card__meta">
				{section && <>{section} · </>}
				{video.seconds} s
			</p>
		</div>
	)
}

/** Toutes les vidéos d'une app, dans l'ordre de `src/videos.ts`. */
export function VideoList({ app }: { app: VideoApp }): ReactNode {
	return (
		<div className={clsx('video-list', `video-list--${app}`)}>
			{VIDEOS[app].map((video) => (
				<VideoCard key={video.file} video={video} />
			))}
		</div>
	)
}

/** Les boutons sous le titre, qui mènent à chaque partie de la page. */
export function VideoJumps({ children }: { children: ReactNode }): ReactNode {
	return <div className="video-jumps">{children}</div>
}

type JumpProps = { to: string; icon: string; children: ReactNode }

export function VideoJump({ to, icon, children }: JumpProps): ReactNode {
	return (
		<a className="video-jump" href={to}>
			<Icon name={icon} />
			{children}
		</a>
	)
}

type HomeVideosProps = { title: string; all: string; label: string; children: ReactNode }

/** « En vidéo » sur l'accueil : trois vidéos, et à droite du titre le lien vers toutes. */
export function HomeVideos({ title, all, label, children }: HomeVideosProps): ReactNode {
	return (
		<section className="home-videos">
			<div className="home-videos__head">
				<h2 className="home-section__title">{title}</h2>
				<Link to={all}>{label}</Link>
			</div>
			<div className="home-videos__list">{children}</div>
		</section>
	)
}

/** Une vidéo de l'accueil, par son chemin dans `src/videos.ts`. */
export function HomeVideo({ video: file }: { video: string }): ReactNode {
	const video = videoByFile(file)
	const { title } = useVideoText(video)
	return (
		<div className="home-video">
			<VideoPlayer video={video} />
			<p className="home-video__caption">
				<span>{title}</span>
				<span className="home-video__duration">{video.seconds} s</span>
			</p>
		</div>
	)
}
