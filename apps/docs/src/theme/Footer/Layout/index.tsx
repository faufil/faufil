import Layout from '@theme-original/Footer/Layout'
import type LayoutType from '@theme/Footer/Layout'
import type { ComponentProps, ReactNode } from 'react'
import { AudienceMeasurement, DocumentationLicence } from '../../../components/FooterLinks'

type Props = ComponentProps<typeof LayoutType>

// Pied de page : la licence de la doc et la mesure d'audience, sur la ligne des autres liens.
export default function FooterLayout(props: Props): ReactNode {
	return (
		<Layout
			{...props}
			links={
				<div className="footer__row">
					{props.links}
					<DocumentationLicence />
					<AudienceMeasurement />
				</div>
			}
		/>
	)
}
