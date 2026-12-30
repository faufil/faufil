import { translate } from '@docusaurus/Translate'
import clsx from 'clsx'
import type { ReactNode } from 'react'
import { pastillesAt } from '../pastille-places'
import { PASTILLES } from '../pastilles'
import Icon from './Icon'

/** Le texte d'une pastille, dans la langue du site. */
export function pastilleLabel(value: string): string {
	const pastille = PASTILLES[value]
	return translate({ id: `faufil.pastille.${pastille.id}`, message: pastille.en })
}

/** Ce qui sépare une pastille du texte qui la suit : `': '` en anglais, `' : '` en français. */
export function pastilleSeparator(): string {
	return translate({ id: 'faufil.pastille.separator', message: ': ' })
}

type BadgeProps = { value: string; className?: string; hidden?: boolean }

/**
 * Une pastille seule, dans une ligne : à côté d'un titre, d'une carte ou d'une limite.
 * `doc-pastille--unindexed` la tient hors de l'index de la recherche (docusaurus.config.ts).
 */
export function PastilleBadge({ value, className, hidden }: BadgeProps): ReactNode {
	const pastille = PASTILLES[value]
	return (
		<span
			className={clsx('doc-pastille', `doc-pastille--${pastille.tone}`, className)}
			data-pastille={pastille.id}
			aria-hidden={hidden || undefined}
		>
			<Icon name={pastille.icon} />
			{pastilleLabel(value)}
		</span>
	)
}

/**
 * `:pastille[…]` au début d'un paragraphe ou d'une puce. Lecteur d'écran et recherche lisent
 * « Auto-hébergement : » (« Self-hosted: ») devant le texte.
 */
export function DocPastille({ value }: { value: string }): ReactNode {
	return (
		<>
			<PastilleBadge value={value} className="doc-pastille--lead" />
			<span className="sr-only">{pastilleSeparator()}</span>
		</>
	)
}

/** Les pastilles `title` d'une page, à côté de son titre ou sur sa carte. */
export function titlePastilles(values: string[], unindexed = false): ReactNode[] {
	return pastillesAt(values, 'title').map((value) => (
		<PastilleBadge
			key={value}
			value={value}
			className={clsx('doc-pastille--title', unindexed && 'doc-pastille--unindexed')}
		/>
	))
}

/** La phrase sous l'en-tête d'une page, pour ses pastilles qui en ont une. */
export function PastilleNotes({ values }: { values: string[] }): ReactNode {
	return values
		.filter((value) => PASTILLES[value].note)
		.map((value) => {
			const pastille = PASTILLES[value]
			return (
				<p key={value} className="doc-pastille-note" data-pastille={pastille.id}>
					{translate({ id: `faufil.pastille.${pastille.id}.note`, message: pastille.note ?? '' })}
				</p>
			)
		})
}
