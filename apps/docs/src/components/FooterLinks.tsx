import { translate } from '@docusaurus/Translate'
import useDocusaurusContext from '@docusaurus/useDocusaurusContext'
import { type ReactNode, useEffect, useState } from 'react'
import { isRefused, setRefused } from '../audience'

// Pied de page : le lien vers la mesure d'audience et le bouton pour la refuser ou
// l'accepter, sur la même ligne que les autres liens.
export function AudienceMeasurement(): ReactNode {
	const { i18n } = useDocusaurusContext()
	// Rendu serveur sans stockage : l'état réel est lu au montage.
	const [refused, setRefusedState] = useState(false)
	useEffect(() => setRefusedState(isRefused()), [])
	const anchor = i18n.currentLocale === 'en' ? 'audience-measurement' : 'mesure-audience'
	const toggle = () => {
		setRefused(!refused)
		setRefusedState(isRefused())
	}
	return (
		<div className="footer__links footer__audience">
			<a
				className="footer__link-item"
				href={`https://faufil.org/legal/confidentialite.html#${anchor}`}
			>
				{translate({ id: 'faufil.footer.audience', message: 'Audience measurement' })}
			</a>
			<button type="button" className="footer__audience-toggle" onClick={toggle}>
				{refused
					? translate({
							id: 'faufil.footer.audienceAccept',
							message: 'Accept audience measurement',
						})
					: translate({
							id: 'faufil.footer.audienceRefuse',
							message: 'Refuse audience measurement',
						})}
			</button>
		</div>
	)
}

// Licence des pages, captures et vidéos : CC-BY-SA 4.0, résumé dans la langue du lecteur.
export function DocumentationLicence(): ReactNode {
	const { i18n } = useDocusaurusContext()
	const deed = i18n.currentLocale === 'en' ? 'deed.en' : 'deed.fr'
	return (
		<div className="footer__links">
			<a
				className="footer__link-item"
				href={`https://creativecommons.org/licenses/by-sa/4.0/${deed}`}
				rel="license"
			>
				{translate({ id: 'faufil.footer.licence', message: 'CC BY-SA 4.0 licence' })}
			</a>
		</div>
	)
}
