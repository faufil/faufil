import Head from '@docusaurus/Head'
import Link from '@docusaurus/Link'
import { translate } from '@docusaurus/Translate'
import { DocsSidebarProvider } from '@docusaurus/plugin-content-docs/client'
import { useHistory, useLocation } from '@docusaurus/router'
import { usePluralForm } from '@docusaurus/theme-common'
import useBaseUrl from '@docusaurus/useBaseUrl'
import useDocusaurusContext from '@docusaurus/useDocusaurusContext'
import { usePluginData } from '@docusaurus/useGlobalData'
import useIsBrowser from '@docusaurus/useIsBrowser'
import {
	fetchIndexesByWorker,
	searchByWorker,
} from '@easyops-cn/docusaurus-search-local/dist/client/client/theme/searchByWorker'
import { getStemmedPositions } from '@easyops-cn/docusaurus-search-local/dist/client/client/utils/getStemmedPositions'
import { highlight } from '@easyops-cn/docusaurus-search-local/dist/client/client/utils/highlight'
import { highlightStemmed } from '@easyops-cn/docusaurus-search-local/dist/client/client/utils/highlightStemmed'
import Icon from '@site/src/components/Icon'
import { PLUGIN, usePageMeta } from '@site/src/components/use-page-meta'
import type { SearchData } from '@site/src/plugins/search-data'
import { DocType, type PageResult, groupByPage } from '@site/src/search/page-results'
import DocRootLayout from '@theme-original/DocRoot/Layout'
import HomeBreadcrumbItem from '@theme/DocBreadcrumbs/Items/Home'
import Layout from '@theme/Layout'
import { type FormEvent, type ReactNode, useEffect, useState } from 'react'

// La page de recherche (maquette docs/design-refs/1925-refonte-doc, écrans 13 et 14) :
// le menu de la doc à gauche, une carte par page trouvée, puis trois pistes quand on ne trouve
// pas. Elle remplace celle du greffon, qui montrait un résultat par section.

const CONTACT = 'hello@faufil.org'
const LIMIT = 100

function useQuery(): [string, (q: string) => void] {
	const location = useLocation()
	const history = useHistory()
	// Lue après le montage seulement : la page construite n'a pas de requête, l'hydratation non plus.
	const isBrowser = useIsBrowser()
	const fromUrl = isBrowser ? (new URLSearchParams(location.search).get('q') ?? '') : ''
	const [query, setQuery] = useState(fromUrl)
	useEffect(() => setQuery(fromUrl), [fromUrl])
	const update = (q: string) => {
		setQuery(q)
		const params = new URLSearchParams(location.search)
		if (q) params.set('q', q)
		else params.delete('q')
		history.replace({ search: params.toString() })
	}
	return [query, update]
}

function useResults(query: string): PageResult[] | undefined {
	const { siteConfig } = useDocusaurusContext()
	const [results, setResults] = useState<PageResult[]>()
	useEffect(() => {
		fetchIndexesByWorker(siteConfig.baseUrl, '')
	}, [siteConfig.baseUrl])
	useEffect(() => {
		if (!query.trim()) {
			setResults(undefined)
			return
		}
		let current = true
		searchByWorker(siteConfig.baseUrl, '', query, LIMIT).then((raw) => {
			if (current) setResults(groupByPage(raw))
		})
		return () => {
			current = false
		}
	}, [query, siteConfig.baseUrl])
	return results
}

function excerptHtml(page: PageResult): string | undefined {
	const hit = page.excerpt
	if (!hit) return undefined
	if (hit.type === DocType.Description) return highlight(hit.document.t, hit.tokens)
	return highlightStemmed(hit.document.t, getStemmedPositions(hit.metadata, 't'), hit.tokens, 140)
}

const useSearchData = () => usePluginData(PLUGIN) as Partial<SearchData> | undefined

function ResultCard({ page }: { page: PageResult }): ReactNode {
	const meta = usePageMeta(page.url)
	const path = useSearchData()?.images?.[page.url]
	const image = useBaseUrl(path ?? '')
	const excerpt = excerptHtml(page)
	return (
		<article className="search-result">
			<span className="doc-tile">
				<Icon name={meta?.icon ?? 'book-open'} />
			</span>
			<div className="search-result__text">
				<h2 className="search-result__title">
					<Link to={page.url}>{meta?.title ?? page.title}</Link>
				</h2>
				{page.section && <div className="search-result__section">{page.section}</div>}
				{excerpt ? (
					// biome-ignore lint/security/noDangerouslySetInnerHtml: extrait échappé par le greffon, seules ses balises <mark> restent
					<p className="search-result__excerpt" dangerouslySetInnerHTML={{ __html: excerpt }} />
				) : (
					meta?.description && <p className="search-result__excerpt">{meta.description}</p>
				)}
				{page.shortcuts.length > 0 && (
					<div className="search-result__shortcuts">
						{page.shortcuts.map((s) => (
							<Link key={s.to} className="search-result__shortcut" to={s.to}>
								{s.label}
							</Link>
						))}
					</div>
				)}
			</div>
			{path && (
				<span className="search-result__image">
					<img src={image} alt="" loading="lazy" />
				</span>
			)}
		</article>
	)
}

function HelpCard(props: { to: string; icon: string; title: string; text: string }): ReactNode {
	return (
		<Link className="search-help__card" to={props.to}>
			<span className="doc-tile doc-tile--neutral">
				<Icon name={props.icon} />
			</span>
			<span className="search-help__text">
				<strong>{props.title}</strong>
				<span>{props.text}</span>
			</span>
			<Icon name="chevron-right" className="search-help__chevron" />
		</Link>
	)
}

function Help(): ReactNode {
	return (
		<section className="search-help">
			<h2>{translate({ id: 'faufil.search.help', message: "Can't find it?" })}</h2>
			<div className="search-help__cards">
				<HelpCard
					to="/concepts/vocabulaire"
					icon="book-open"
					title={translate({ id: 'faufil.search.vocabulary', message: 'Vocabulary' })}
					text={translate({
						id: 'faufil.search.vocabularyText',
						message: "Faufil's words, with a picture.",
					})}
				/>
				<HelpCard
					to="/app-terrain/depannage"
					icon="wrench"
					title={translate({ id: 'faufil.search.troubleshooting', message: 'Troubleshooting' })}
					text={translate({
						id: 'faufil.search.troubleshootingText',
						message: 'The most common problems.',
					})}
				/>
				<HelpCard
					to={`mailto:${CONTACT}`}
					icon="message-square"
					title={translate({ id: 'faufil.report.link', message: 'Write to the team' })}
					text={translate({ id: 'faufil.search.writeText', message: 'By email.' })}
				/>
			</div>
		</section>
	)
}

function Count({ count, query }: { count: number; query: string }): ReactNode {
	const { selectMessage } = usePluralForm()
	const text =
		count === 0
			? translate({ id: 'faufil.search.none', message: 'No page mentions “{query}”' }, { query })
			: selectMessage(
					count,
					translate(
						{
							id: 'faufil.search.count',
							message: '1 page mentions “{query}”|{count} pages mention “{query}”',
						},
						{ count, query },
					),
				)
	return (
		<p className="search-count" aria-live="polite">
			{text}
		</p>
	)
}

function SearchContent(): ReactNode {
	const [query, setQuery] = useQuery()
	const results = useResults(query)
	const title = translate({ id: 'faufil.search.title', message: 'Search' })
	const label = translate({ id: 'faufil.home.search', message: 'Search the documentation' })
	const submit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		const input = event.currentTarget.elements.namedItem('q') as HTMLInputElement | null
		setQuery(input?.value ?? query)
	}
	return (
		<div className="search-page">
			<h1>{title}</h1>
			<form className="home-search search-page__form" onSubmit={submit}>
				<label className="home-search__field">
					<Icon name="search" />
					<span className="sr-only">{label}</span>
					<input
						type="search"
						name="q"
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder={label}
						autoComplete="off"
						// biome-ignore lint/a11y/noAutofocus: on arrive ici pour taper une recherche
						autoFocus
					/>
				</label>
				<button type="submit" className="button button--primary home-search__submit">
					{translate({ id: 'faufil.home.searchSubmit', message: 'Search' })}
				</button>
			</form>
			{results && <Count count={results.length} query={query.trim()} />}
			{results && results.length > 0 && (
				<div className="search-results">
					{results.map((page) => (
						<ResultCard key={page.url} page={page} />
					))}
				</div>
			)}
			{query.trim() && <Help />}
		</div>
	)
}

function Breadcrumb({ title }: { title: string }): ReactNode {
	return (
		<div className="breadcrumb-bar">
			<nav
				className="theme-doc-breadcrumbs"
				aria-label={translate({
					id: 'theme.docs.breadcrumbs.navAriaLabel',
					message: 'Breadcrumbs',
				})}
			>
				<ul className="breadcrumbs">
					<HomeBreadcrumbItem />
					<li className="breadcrumbs__item breadcrumbs__item--active">
						<span className="breadcrumbs__link">{title}</span>
					</li>
				</ul>
			</nav>
		</div>
	)
}

export default function SearchPage(): ReactNode {
	const data = useSearchData()
	const title = translate({ id: 'faufil.search.title', message: 'Search' })
	return (
		<Layout title={title}>
			<Head>
				<meta name="robots" content="noindex, follow" />
			</Head>
			<Breadcrumb title={title} />
			<DocsSidebarProvider name="main" items={data?.sidebar ?? []}>
				<DocRootLayout>
					<SearchContent />
				</DocRootLayout>
			</DocsSidebarProvider>
		</Layout>
	)
}
