import { translate } from '@docusaurus/Translate'
import useBaseUrl from '@docusaurus/useBaseUrl'
import clsx from 'clsx'
import { type ReactNode, useRef, useState } from 'react'
import Icon from './Icon'

type Props = {
	kind: 'image' | 'video'
	src: string
	/** Ce que montre le média (le texte entre crochets). */
	alt: string
	/** La légende (le texte entre guillemets). */
	caption?: string
	/** `phone` pour l'App Terrain, `screen` pour le reste. */
	frame: 'phone' | 'screen'
	poster?: string
}

// Image encadrée ou lecteur vidéo, produit par `src/remark/media.ts`. Une vidéo ne se
// charge pas avant qu'on la lance (`preload="none"`), sans son ; ses commandes apparaissent
// pendant la lecture, à la place du bouton.
function Video({ src, alt, poster }: Pick<Props, 'src' | 'alt' | 'poster'>): ReactNode {
	const ref = useRef<HTMLVideoElement>(null)
	const [started, setStarted] = useState(false)
	const label = translate(
		{ id: 'faufil.media.play', message: 'Play the video: {label}' },
		{ label: alt },
	)
	return (
		<div className="doc-video">
			<video
				ref={ref}
				src={src}
				poster={poster}
				preload="none"
				muted
				playsInline
				controls={started}
				aria-label={alt}
				onPlay={() => setStarted(true)}
			/>
			{!started && (
				<button
					type="button"
					className="doc-video__play"
					aria-label={label}
					onClick={() => {
						setStarted(true)
						void ref.current?.play()
					}}
				>
					<Icon name="play" />
				</button>
			)}
		</div>
	)
}

export default function DocMedia({ kind, alt, caption, frame, ...props }: Props): ReactNode {
	const src = useBaseUrl(props.src)
	const poster = useBaseUrl(props.poster ?? '')
	return (
		<figure className={clsx('doc-media', `doc-media--${frame}`)}>
			<div className="doc-media__frame">
				{kind === 'video' ? (
					<Video src={src} alt={alt} poster={props.poster ? poster : undefined} />
				) : (
					<img src={src} alt={alt} loading="lazy" decoding="async" />
				)}
			</div>
			{caption && <figcaption className="doc-media__caption">{caption}</figcaption>}
		</figure>
	)
}
