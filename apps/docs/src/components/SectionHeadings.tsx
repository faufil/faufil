import Heading from '@theme/Heading'
import clsx from 'clsx'
import type { ComponentProps, ReactNode } from 'react'
import Icon from './Icon'
import { PastilleBadge, PastilleNotes, titlePastilles } from './PastilleBadge'

// Titres de page et de section avec leurs pastilles, et icônes du plan.

type HeadingProps = ComponentProps<'h1'>

/** Un titre et ses pastilles `title`, qui passent sous le titre quand la ligne est pleine. */
export function TitleWithPastilles({
	pastilles,
	children,
	...props
}: HeadingProps & { pastilles: string[] }) {
	const badges = titlePastilles(pastilles, true)
	if (badges.length === 0)
		return (
			<Heading as="h1" {...props}>
				{children}
			</Heading>
		)
	return (
		<Heading as="h1" {...props} className={clsx(props.className, 'doc-title-with-pastille')}>
			<span>{children}</span>
			{badges}
		</Heading>
	)
}

/** Un titre hors des pages de la doc, avec ses pastilles `title` et leur phrase. */
export function PlainPageTitle(props: HeadingProps & { pastilles: string[] }): ReactNode {
	return (
		<>
			<TitleWithPastilles {...props} />
			<PastilleNotes values={props.pastilles} />
		</>
	)
}

type SectionProps = ComponentProps<'h2'> & { 'data-pastille'?: string }

/** La pastille d'un titre de section, posée par `src/remark/pastilles.ts`. */
function headingPastille(props: SectionProps): { pastille?: string; rest: ComponentProps<'h2'> } {
	const { 'data-pastille': pastille, ...rest } = props
	return { pastille, rest }
}

function withPastille(children: ReactNode, pastille: string | undefined): ReactNode {
	if (!pastille) return children
	return (
		<>
			<span>{children}</span>
			<PastilleBadge value={pastille} className="doc-pastille--title doc-pastille--unindexed" />
		</>
	)
}

export function SubsectionTitle(props: SectionProps): ReactNode {
	const { pastille, rest } = headingPastille(props)
	return (
		<Heading
			as="h3"
			{...rest}
			className={clsx(rest.className, pastille && 'doc-title-with-pastille')}
		>
			{withPastille(rest.children, pastille)}
		</Heading>
	)
}

// Une icône par titre du plan, reconnue à l'ancre : les titres anglais portent
// l'ancre du titre français.
const PLAN_ICONS: Record<string, string> = {
	'à-quoi-ça-sert': 'info',
	activer: 'power',
	'côté-coordination': 'monitor',
	'côté-terrain': 'smartphone',
	'sans-réseau': 'wifi-off',
	'limites-et-problèmes-fréquents': 'circle-question-mark',
}

export function SectionTitle(props: SectionProps): ReactNode {
	const { pastille, rest } = headingPastille(props)
	const { children, ...attributes } = rest
	const icon = attributes.id ? PLAN_ICONS[attributes.id] : undefined
	const className = clsx(
		attributes.className,
		icon && 'doc-plan-heading',
		pastille && 'doc-title-with-pastille',
	)
	return (
		<Heading as="h2" {...attributes} className={className}>
			{icon && <Icon name={icon} className="doc-plan-heading__icon" />}
			{withPastille(children, pastille)}
		</Heading>
	)
}
