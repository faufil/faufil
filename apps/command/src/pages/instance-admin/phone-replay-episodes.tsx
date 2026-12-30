// (mockup 2601-rejeu-suivi/01) — « À regarder »: the episodes of a replayed Suivi,
// worded in lib/phone-replay-causes. Choosing one moves the cursor and zoom there.
import { useTranslation } from 'react-i18next'

import { type Episode, describeEpisode, listedEpisodes } from '@/lib/phone-replay-causes'
import type { MeasureTracks } from '@/lib/phone-replay-measures'

const key = 'instanceAdmin.replay'

export function EpisodeList({
	episodes,
	tracks,
	cursorAt,
	onSelect,
}: {
	episodes: readonly Episode[]
	tracks: MeasureTracks
	cursorAt: number | null
	onSelect: (episode: Episode) => void
}) {
	const { t, i18n } = useTranslation()
	const time = new Intl.DateTimeFormat(i18n.language, { hour: '2-digit', minute: '2-digit' })
	const sorted = listedEpisodes(episodes)
	return (
		<section className="flex max-h-[420px] flex-col overflow-hidden rounded-xl border bg-card">
			<h2 className="border-b px-4 py-3 text-lg font-semibold">{t(`${key}.episodes.title`)}</h2>
			{sorted.length === 0 ? (
				<p className="px-4 py-3 text-sm text-muted-foreground">{t(`${key}.episodes.none`)}</p>
			) : (
				<ul className="flex flex-col divide-y overflow-y-auto">
					{sorted.map((episode) => {
						const from = new Date(episode.from)
						const to = new Date(episode.to)
						const active =
							cursorAt !== null && cursorAt >= from.getTime() && cursorAt <= to.getTime()
						const text = describeEpisode(t, time, episode, { episodes, tracks })
						return (
							<li key={`${episode.kind}-${from.getTime()}`}>
								<button
									type="button"
									aria-current={active || undefined}
									onClick={() => onSelect(episode)}
									className={`grid w-full grid-cols-[6.5rem_1fr] gap-3 px-4 py-3 text-left text-sm hover:bg-muted ${active ? 'bg-accent text-accent-foreground' : ''}`}
								>
									<span className="tabular-nums text-muted-foreground">
										{t(`${key}.episodes.range`, { from: time.format(from), to: time.format(to) })}
									</span>
									<span className="flex flex-col gap-0.5">
										<span className="font-medium">{text.title}</span>
										{text.detail && <span className="text-muted-foreground">{text.detail}</span>}
									</span>
								</button>
							</li>
						)
					})}
				</ul>
			)}
		</section>
	)
}
