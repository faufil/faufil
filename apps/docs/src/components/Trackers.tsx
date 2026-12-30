import Link from '@docusaurus/Link'
import useDocusaurusContext from '@docusaurus/useDocusaurusContext'
import clsx from 'clsx'
import { type ReactNode, useState } from 'react'
import {
	type FeatureState,
	TRACKERS,
	type Text,
	type Tracker,
	type TrackerFamily,
	type TrackerFeature,
	type TrackerLevel,
} from '../trackers'
import Icon from './Icon'
import TrackerDrawing from './TrackerDrawing'
import '../css/trackers.css'

// Page « Trackers compatibles » : une fiche par appareil de `src/trackers.ts`, et des
// boutons pour n'en voir qu'une famille.

const FAMILIES: Record<TrackerFamily, Text> = {
	phone: { fr: 'Téléphone', en: 'Phone' },
	radio: { fr: 'Balises radio', en: 'Radio beacons' },
	gps: { fr: 'Boîtiers GPS', en: 'GPS units' },
	satellite: 'Satellite',
	tag: { fr: 'Étiquettes Bluetooth', en: 'Bluetooth tags' },
}

const LEVELS: Record<TrackerLevel, Text> = {
	supported: { fr: 'Pris en charge', en: 'Supported' },
	planned: { fr: 'Prévu', en: 'Planned' },
	study: { fr: "À l'étude", en: 'Under study' },
	unsuitable: { fr: 'Pas adapté', en: 'Not suited' },
}

const STATES: Record<FeatureState, Text> = {
	yes: { fr: 'Oui', en: 'Yes' },
	planned: LEVELS.planned,
	study: LEVELS.study,
	maker: { fr: 'Fabricant seulement', en: 'Maker only' },
	no: { fr: 'Non', en: 'No' },
}

const FEATURES: { key: TrackerFeature; icon: string; label: Text }[] = [
	{ key: 'position', icon: 'map-pin', label: 'Position' },
	{ key: 'sos', icon: 'triangle-alert', label: 'SOS' },
	{ key: 'messages', icon: 'message-square', label: 'Messages' },
	{ key: 'points', icon: 'flag', label: { fr: "Points d'intérêt", en: 'Points of interest' } },
]

const DETAILS: { key: 'protocol' | 'range' | 'battery' | 'subscription'; label: Text }[] = [
	{ key: 'protocol', label: { fr: 'Protocole', en: 'Protocol' } },
	{ key: 'range', label: { fr: 'Portée', en: 'Range' } },
	{ key: 'battery', label: { fr: 'Autonomie', en: 'Battery' } },
	{ key: 'subscription', label: { fr: 'Abonnement', en: 'Subscription' } },
]

/** Le texte dans la langue de la page. */
function useText(): (text: Text) => string {
	const { currentLocale } = useDocusaurusContext().i18n
	return (text) => (typeof text === 'string' ? text : currentLocale === 'en' ? text.en : text.fr)
}

/** L'étiquette d'un niveau, sur les fiches et dans la liste des niveaux. */
export function TrackerBadge({ level }: { level: TrackerLevel }): ReactNode {
	const t = useText()
	return (
		<span className={clsx('tracker-level', `tracker-level--${level}`)}>{t(LEVELS[level])}</span>
	)
}

function TrackerCard({ tracker }: { tracker: Tracker }): ReactNode {
	const t = useText()
	return (
		<article className="tracker-card">
			<div className="tracker-card__figure">
				<TrackerBadge level={tracker.level} />
				<TrackerDrawing name={tracker.drawing} />
			</div>
			<div className="tracker-card__body">
				<p className="tracker-card__maker">{t(tracker.maker)}</p>
				<h2 className="tracker-card__name" id={tracker.id}>
					{t(tracker.name)}
				</h2>
				<p>{t(tracker.description)}</p>
				<ul className="tracker-card__features">
					{FEATURES.map(({ key, icon, label }) => (
						<li key={key} className={clsx(tracker.features[key] === 'no' && 'is-off')}>
							<Icon name={icon} />
							<span>
								{t(label)} <small>{t(STATES[tracker.features[key]])}</small>
							</span>
						</li>
					))}
				</ul>
				<dl className="tracker-card__details">
					{DETAILS.map(({ key, label }) => {
						const value = tracker[key]
						return (
							value && (
								<div key={key}>
									<dt>{t(label)}</dt>
									<dd>{t(value)}</dd>
								</div>
							)
						)
					})}
				</dl>
				<Link className="tracker-card__source" to={tracker.source.url}>
					{t(tracker.source.label)}
				</Link>
			</div>
		</article>
	)
}

/** Les fiches, et un bouton par famille. Sans JavaScript, toutes les fiches sont là. */
export function TrackerCatalog(): ReactNode {
	const t = useText()
	const [family, setFamily] = useState<TrackerFamily | null>(null)
	const filters: [TrackerFamily | null, Text][] = [
		[null, { fr: 'Tous', en: 'All' }],
		...(Object.entries(FAMILIES) as [TrackerFamily, Text][]),
	]
	return (
		<>
			<fieldset
				className="tracker-filters"
				aria-label={t({ fr: "Famille d'appareils", en: 'Device family' })}
			>
				{filters.map(([key, label]) => (
					<button
						key={key ?? 'all'}
						type="button"
						aria-pressed={family === key}
						onClick={() => setFamily(key)}
					>
						{t(label)}
					</button>
				))}
			</fieldset>
			<div className="tracker-list">
				{TRACKERS.filter((tracker) => !family || tracker.family === family).map((tracker) => (
					<TrackerCard key={tracker.id} tracker={tracker} />
				))}
			</div>
		</>
	)
}
