import Link from '@docusaurus/Link'
import { useLocation } from '@docusaurus/router'
import useBaseUrl from '@docusaurus/useBaseUrl'
import clsx from 'clsx'
import { Children, type ReactNode, isValidElement } from 'react'
import Icon from './Icon'
import { titlePastilles } from './PastilleBadge'
import { samePage } from './same-page'
import { usePageMeta } from './use-page-meta'
import { useSections } from './use-sections'

// Pages de rubrique et accueil (maquette docs/design-refs/1925-refonte-doc, captures 01
// et 02). Le titre, l'icône et la phrase d'une page viennent de son en-tête, jamais recopiés.

/** Une page en carte : son icône, son titre, sa `description`. `permalink` est déjà complet. */
export function PageCard({ permalink }: { permalink: string }): ReactNode {
	const meta = usePageMeta(permalink)
	if (!meta) return null
	return (
		<Link className="section-card" to={permalink}>
			{meta.icon && (
				<span className={clsx('doc-tile', `doc-tile--${meta.tone}`)}>
					<Icon name={meta.icon} />
				</span>
			)}
			<span className="section-card__text">
				<span className="section-card__title">
					{meta.label ?? meta.title}
					{titlePastilles(meta.pastilles, true)}
				</span>
				{meta.description && <span className="section-card__description">{meta.description}</span>}
			</span>
			<Icon name="chevron-right" className="section-card__chevron" />
		</Link>
	)
}

/** Les pages d'une rubrique en cartes : trois par ligne quand il y en a trois, sinon deux. */
export function PageCards({ pages }: { pages: string[] }): ReactNode {
	return (
		<div className={clsx('section-cards', pages.length === 3 && 'section-cards--three')}>
			{pages.map((permalink) => (
				<PageCard key={permalink} permalink={permalink} />
			))}
		</div>
	)
}

/** Sur une page de rubrique, les cartes de ses pages, dans l'ordre du menu. */
export function SectionPages(): ReactNode {
	const { pathname } = useLocation()
	const section = useSections().find((s) => samePage(s.permalink, pathname))
	return section ? <PageCards pages={section.pages} /> : null
}

/** Sur l'accueil, les rubriques demandées (`/securite`…), chacune avec ses pages. */
export function HomeSections({ sections }: { sections: string[] }): ReactNode {
	const all = useSections()
	const base = useBaseUrl('/')
	return (
		<>
			{sections.map((path) => {
				const section = all.find((s) => samePage(s.permalink, `${base}${path.slice(1)}`))
				return section ? <HomeSection key={path} {...section} /> : null
			})}
		</>
	)
}

function HomeSection({ permalink, pages }: { permalink: string; pages: string[] }): ReactNode {
	const meta = usePageMeta(permalink)
	return (
		<section className="home-section">
			<h2 className="home-section__title">
				<Link to={permalink}>{meta?.title}</Link>
			</h2>
			<PageCards pages={pages} />
		</section>
	)
}

const isMedia = (child: ReactNode) =>
	isValidElement<{ frame?: string; kind?: string }>(child) &&
	child.props.frame !== undefined &&
	child.props.kind !== undefined

/**
 * Un bloc : le texte à gauche, les images à droite ; sans image, toute la largeur. Avec `page`,
 * l'en-tête est celui de la page, et le texte la liste de liens vers ses sections.
 */
export function DocBlock({ page, children }: { page?: string; children: ReactNode }): ReactNode {
	const items = Children.toArray(children)
	const media = items.filter(isMedia)
	const text = items.filter((child) => !isMedia(child))
	return (
		<div className={clsx('doc-block', media.length > 0 && 'doc-block--media')}>
			<div className="doc-block__text">
				{page && <BlockHead page={page} />}
				{text}
			</div>
			{media.length > 0 && (
				<div className={clsx('doc-block__media', `doc-block__media--${media.length}`)}>{media}</div>
			)}
		</div>
	)
}

function BlockHead({ page }: { page: string }): ReactNode {
	const permalink = useBaseUrl(page)
	const meta = usePageMeta(permalink)
	return (
		<header className="doc-block__head">
			{meta?.icon && (
				<span className={clsx('doc-tile', `doc-tile--${meta.tone}`)}>
					<Icon name={meta.icon} />
				</span>
			)}
			<h2 className="doc-block__title">
				<Link to={permalink}>{meta?.title ?? page}</Link>
			</h2>
			{meta?.description && <p className="doc-block__description">{meta.description}</p>}
		</header>
	)
}
