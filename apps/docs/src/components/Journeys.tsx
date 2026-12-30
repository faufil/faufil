import Link from '@docusaurus/Link'
import useBaseUrl from '@docusaurus/useBaseUrl'
import clsx from 'clsx'
import type { ReactNode } from 'react'
import { isSelfHostedPage } from '../doc-mode'
import Icon from './Icon'
import { usePageMeta } from './use-page-meta'

// « Pour démarrer » sur l'accueil (maquettes docs/design-refs/1925-refonte-doc, capture 01, et
// docs/design-refs/2946-doc-cloud-auto-hebergement, capture 02).

/** Les parcours côte à côte : deux en mode Cloud, trois en mode Auto-hébergement. */
export function Journeys({ children }: { children: ReactNode }): ReactNode {
	return <div className="home-journeys">{children}</div>
}

type JourneyProps = { icon: string; title: string; to: string; children: ReactNode }

/**
 * Un parcours : son titre mène à sa page de départ, sa liste numérotée aux pages de chaque étape.
 * Celui qui part d'une page réservée à l'auto-hébergement est masqué en mode Cloud.
 */
export function Journey({ icon, title, to, children }: JourneyProps): ReactNode {
	const selfHosted = isSelfHostedPage(usePageMeta(useBaseUrl(to))?.pastilles)
	return (
		<section className={clsx('home-journey', selfHosted && 'doc-mode-hide-cloud')}>
			<h3 className="home-journey__title">
				<Icon name={icon} />
				<Link to={to}>{title}</Link>
			</h3>
			{children}
		</section>
	)
}
