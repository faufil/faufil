import Head from '@docusaurus/Head'
import Link from '@docusaurus/Link'
import { Redirect } from '@docusaurus/router'
import useBaseUrl from '@docusaurus/useBaseUrl'

// Une ancienne adresse publique qui répond encore : le HTML statique renvoie
// par meta refresh, le navigateur par la route. Pas de greffon de redirection.
export default function MovedPage({ to, label }: { to: string; label: string }) {
	const target = useBaseUrl(to)
	return (
		<>
			<Head>
				<meta httpEquiv="refresh" content={`0; url=${target}`} />
				<link rel="canonical" href={target} />
			</Head>
			<Redirect to={target} />
			<Link to={target}>{label}</Link>
		</>
	)
}
