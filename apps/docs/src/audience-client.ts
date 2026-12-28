import type { ClientModule } from '@docusaurus/types'
import { countPageView, externalReferrer, isNewPage } from './audience'

// Module client : une page vue à chaque adresse ouverte, la provenance à la première
// seulement. Les pages livrées dans l'App Terrain viennent du Markdown et n'en ont rien.
const audienceModule: ClientModule = {
	onRouteDidUpdate({ location, previousLocation }) {
		if (!isNewPage(location, previousLocation)) return
		countPageView(
			location.pathname,
			previousLocation ? undefined : externalReferrer(document.referrer),
		)
	},
}

export default audienceModule
