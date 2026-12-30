import { translate } from '@docusaurus/Translate'
import type { ReactNode } from 'react'
import { setDocMode } from './doc-mode-client'

// Une page réservée à l'auto-hébergement, ouverte en mode Cloud par un lien ou la recherche :
// un bandeau bleu à la place de la phrase sous le titre (maquette
// docs/design-refs/2946-doc-cloud-auto-hebergement, captures 05 et 12). Le mode ne change
// qu'au geste de la personne.
export default function SelfHostedBanner(): ReactNode {
	return (
		<div className="doc-mode-banner doc-mode-show-cloud">
			<p className="doc-mode-banner__text">
				<strong>
					{translate({ id: 'faufil.docMode.banner', message: 'This page is about self-hosting.' })}
				</strong>{' '}
				{translate({
					id: 'faufil.docMode.bannerCloud',
					message: 'You are reading the Cloud documentation.',
				})}
			</p>
			<button
				type="button"
				className="button doc-mode-banner__button"
				onClick={() => setDocMode('self')}
			>
				{translate({ id: 'faufil.docMode.switchToSelf', message: 'Switch to self-hosted' })}
			</button>
		</div>
	)
}
