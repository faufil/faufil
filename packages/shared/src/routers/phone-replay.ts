// Rejouer le Suivi d'une personne (Supervision terrain). Lecture seule, sur
// les positions déjà en base, réservée aux Gestionnaires d'instance.
//
// Une personne est désignée comme dans `instanceAdmin.listTrackerFrames` : `operationId`,
// `assetId`, `userId` (nul pour une balise sans personne). Avec un `userId`, on lit toutes ses
// positions de l'Opération, même si elle a changé de Moyen ; sans, celles du Moyen.
//
// Le Suivi s'appelle `TrackingSession` dans le code (docs/naming-en.md).
import {
	and,
	asc,
	db,
	desc,
	eq,
	gte,
	inArray,
	isNull,
	lt,
	lte,
	positions,
	soloOutingCheckIns,
	soloOutings,
	sql,
	users,
} from '@faufil/db'
import {
	type ReplayPause,
	TRACKING_SESSION_SILENCE_SPLIT_MS,
	describeInterval,
	explainReplayEpisodes,
	findReplayEpisodes,
	lagSeconds,
	launchClockOffsets,
	samplePoints,
	splitIntoTrackingSessions,
	summarizeTrackingSession,
	supervisionIntervalSchema,
	withClockOffset,
} from '@faufil/domain'
import { z } from 'zod'

import { requireInstanceManager } from '../authorization'
import { logInstanceAuditEvent } from '../instance-audit'
import {
	clockOffsetSchema,
	loadReplayMeasures,
	replayEpisodeSchema,
	replayMeasureSchema,
} from '../phone-replay-measures'
import { resolveAssetPauseIntervals } from '../position-report'
import { protectedProcedure, router } from '../trpc'

/** Une page de `listTrackingSessions` couvre 30 jours de positions. */
export const TRACKING_SESSION_PAGE_MS = 30 * 24 * 3_600_000

const personInput = z.object({
	operationId: z.string().uuid(),
	assetId: z.string().uuid(),
	userId: z.string().nullable(),
})
type Person = z.infer<typeof personInput>

const bandSchema = z.object({
	kind: z.enum(['live', 'late', 'none', 'paused']),
	from: z.date(),
	to: z.date(),
})

const summarySchema = z.object({
	startedAt: z.date(),
	endedAt: z.date(),
	pointCount: z.number().int(),
	liveShare: z.number(),
	longestLagSeconds: z.number(),
	silentSeconds: z.number(),
	batteryLossPerHour: z.number().nullable(),
	bands: z.array(bandSchema),
})

const pauseSchema = z.object({ start: z.date(), end: z.date().nullable() })

/** Les positions de la personne : par `userId` dans toute l'Opération, sinon par Moyen. */
function personPositions(person: Person) {
	return person.userId
		? and(eq(positions.operationId, person.operationId), eq(positions.userId, person.userId))
		: and(
				eq(positions.operationId, person.operationId),
				eq(positions.assetId, person.assetId),
				isNull(positions.userId),
			)
}

/** Les Pauses de tous les Moyens où la personne a eu des positions. */
async function resolvePauses(assetIds: Iterable<string>): Promise<ReplayPause[]> {
	const lists = await Promise.all([...new Set(assetIds)].map(resolveAssetPauseIntervals))
	return lists.flat().sort((a, b) => a.start.getTime() - b.start.getTime())
}

function overlaps(pause: ReplayPause, from: Date, to: Date): boolean {
	return pause.start <= to && (pause.end === null || pause.end >= from)
}

async function loadTimingPoints(person: Person, from: Date, before: Date | null) {
	return db
		.select({
			assetId: positions.assetId,
			capturedAt: positions.capturedAt,
			receivedAt: positions.receivedAt,
			batteryLevel: positions.batteryLevel,
		})
		.from(positions)
		.where(
			and(
				personPositions(person),
				gte(positions.capturedAt, from),
				before ? lt(positions.capturedAt, before) : undefined,
			),
		)
		.orderBy(asc(positions.capturedAt), asc(positions.id))
}

async function lastCaptureBefore(person: Person, before: Date): Promise<Date | null> {
	const [row] = await db
		.select({ capturedAt: positions.capturedAt })
		.from(positions)
		.where(and(personPositions(person), lt(positions.capturedAt, before)))
		.orderBy(desc(positions.capturedAt))
		.limit(1)
	return row?.capturedAt ?? null
}

type TimingPoint = Awaited<ReturnType<typeof loadTimingPoints>>[number]

/**
 * Le Suivi le plus ancien de la page peut commencer avant elle : s'il touche une position plus
 * ancienne de moins de 2 heures, il est laissé à la page suivante, qui le lira en entier.
 */
function dropTruncatedOldest(
	sessions: TimingPoint[][],
	olderCapture: Date | null,
): { sessions: TimingPoint[][]; resumeBefore: Date | null } {
	const oldest = sessions[0]
	const first = oldest?.[0]
	const last = oldest?.[oldest.length - 1]
	if (!olderCapture || !first || !last) return { sessions, resumeBefore: null }
	const continues =
		first.capturedAt.getTime() - olderCapture.getTime() <= TRACKING_SESSION_SILENCE_SPLIT_MS
	if (!continues) return { sessions, resumeBefore: null }
	return { sessions: sessions.slice(1), resumeBefore: new Date(last.capturedAt.getTime() + 1) }
}

type AuditActor = Pick<Parameters<typeof logInstanceAuditEvent>[0], 'actorUserId' | 'origin'>

async function auditReplay(actor: AuditActor, person: Person, interval: { from: Date; to: Date }) {
	const [tracker] = person.userId
		? await db.select({ name: users.name }).from(users).where(eq(users.id, person.userId))
		: []
	await logInstanceAuditEvent({
		...actor,
		action: 'tracker.replay.viewed',
		targetType: 'tracker',
		targetId: person.userId ?? person.assetId,
		description: `Rejeu du suivi de ${tracker?.name ?? 'Tracker sans utilisateur'} (${describeInterval(interval)})`,
		metadata: {
			operationId: person.operationId,
			assetId: person.assetId,
			userId: person.userId,
			from: interval.from.toISOString(),
			to: interval.to.toISOString(),
		},
	})
}

async function loadSoloOutings(person: Person, from: Date, to: Date) {
	const outings = await db
		.select({
			id: soloOutings.id,
			startedAt: soloOutings.startedAt,
			plannedEndAt: soloOutings.plannedEndAt,
			endedAt: soloOutings.endedAt,
			checkInIntervalMinutes: soloOutings.checkInIntervalMinutes,
			graceMinutes: soloOutings.graceMinutes,
		})
		.from(soloOutings)
		.where(
			and(
				eq(soloOutings.operationId, person.operationId),
				person.userId
					? eq(soloOutings.userId, person.userId)
					: and(eq(soloOutings.assetId, person.assetId), isNull(soloOutings.userId)),
				lte(soloOutings.startedAt, to),
				sql`(${soloOutings.endedAt} IS NULL OR ${soloOutings.endedAt} >= ${from})`,
			),
		)
		.orderBy(asc(soloOutings.startedAt))
	if (outings.length === 0) return []
	const ids = outings.map((outing) => outing.id)
	// Toute la ligne : seules les deux heures sortent de cette fonction, plus bas.
	const checkIns = await db
		.select()
		.from(soloOutingCheckIns)
		.where(inArray(soloOutingCheckIns.soloOutingId, ids))
		.orderBy(asc(soloOutingCheckIns.capturedAt))
	return outings.map((outing) => ({
		...outing,
		checkIns: checkIns
			.filter((checkIn) => checkIn.soloOutingId === outing.id)
			.map(({ capturedAt, receivedAt }) => ({ capturedAt, receivedAt })),
	}))
}

export const phoneReplayRouter = router({
	// Les Suivis, le plus récent d'abord, 30 jours par page. `before` reprend la page
	// suivante (`nextBefore`). Aucune coordonnée, et rien n'est écrit au Registre : la liste
	// ne dit pas où la personne était.
	listTrackingSessions: protectedProcedure
		.input(personInput.extend({ before: z.string().datetime().nullish() }))
		.output(
			z.object({
				sessions: z.array(summarySchema),
				nextBefore: z.string().nullable(),
			}),
		)
		.query(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)
			const before = input.before ? new Date(input.before) : null
			const windowStart = new Date((before?.getTime() ?? Date.now()) - TRACKING_SESSION_PAGE_MS)

			const [points, olderCapture] = await Promise.all([
				loadTimingPoints(input, windowStart, before),
				lastCaptureBefore(input, windowStart),
			])
			const kept = dropTruncatedOldest(splitIntoTrackingSessions(points), olderCapture)
			const pauses = await resolvePauses(points.map((point) => point.assetId))

			const nextBefore = kept.resumeBefore ?? (olderCapture ? windowStart : null)
			return {
				sessions: kept.sessions
					.map((session) => summarizeTrackingSession(session, pauses))
					.reverse(),
				nextBefore: nextBefore?.toISOString() ?? null,
			}
		}),

	// Un intervalle rejoué en entier : chaque point, les Sorties en solo et leurs Check-ins,
	// les Pauses, le résumé et les épisodes. Lu dans `positions`, jamais dans la Trace lissée.
	// Au-delà de 20 000 points, un sur `sampleEvery` ; résumé et épisodes sur tous.
	// Une ligne au Registre d'instance avant tout ; si elle échoue, rien n'est servi.
	getReplay: protectedProcedure
		.input(personInput.extend({ from: z.coerce.date(), to: z.coerce.date() }))
		.output(
			z.object({
				points: z.array(
					z.object({
						lat: z.number(),
						lon: z.number(),
						accuracy: z.number(),
						speed: z.number().nullable(),
						heading: z.number().nullable(),
						batteryLevel: z.number().nullable(),
						capturedAt: z.date(),
						receivedAt: z.date(),
						lagSeconds: z.number(),
					}),
				),
				sampleEvery: z.number().int(),
				summary: summarySchema.nullable(),
				episodes: z.array(replayEpisodeSchema),
				measures: z.array(replayMeasureSchema),
				clockOffsets: z.array(clockOffsetSchema),
				pauses: z.array(pauseSchema),
				soloOutings: z.array(
					z.object({
						id: z.string(),
						startedAt: z.date(),
						plannedEndAt: z.date(),
						endedAt: z.date().nullable(),
						checkInIntervalMinutes: z.number().int(),
						graceMinutes: z.number().int(),
						checkIns: z.array(z.object({ capturedAt: z.date(), receivedAt: z.date() })),
					}),
				),
			}),
		)
		.query(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)
			const interval = supervisionIntervalSchema.parse({ from: input.from, to: input.to })
			await auditReplay({ actorUserId: ctx.session.user.id, origin: ctx.origin }, input, interval)

			const rows = await db
				.select({
					assetId: positions.assetId,
					lat: positions.lat,
					lon: positions.lon,
					accuracy: positions.accuracy,
					speed: positions.speed,
					heading: positions.heading,
					batteryLevel: positions.batteryLevel,
					capturedAt: positions.capturedAt,
					receivedAt: positions.receivedAt,
				})
				.from(positions)
				.where(
					and(
						personPositions(input),
						gte(positions.capturedAt, interval.from),
						lte(positions.capturedAt, interval.to),
					),
				)
				.orderBy(asc(positions.capturedAt), asc(positions.id))

			const assetIds = rows.length > 0 ? rows.map((row) => row.assetId) : [input.assetId]
			const pauses = (await resolvePauses(assetIds)).filter((pause) =>
				overlaps(pause, interval.from, interval.to),
			)
			// Le délai tient compte de l'horloge du téléphone : chaque calcul lit les
			// points ramenés à l'horloge du serveur, la liste rend leurs heures telles quelles.
			const measures = await loadReplayMeasures(input, interval)
			const clockOffsets = launchClockOffsets(measures)
			const timed = rows.map((row) => withClockOffset(row, clockOffsets))
			const sampled = samplePoints(rows)
			return {
				points: sampled.points.map(({ assetId: _assetId, ...point }) => ({
					...point,
					lagSeconds: lagSeconds(withClockOffset(point, clockOffsets)),
				})),
				sampleEvery: sampled.every,
				summary: timed.length > 0 ? summarizeTrackingSession(timed, pauses) : null,
				episodes: explainReplayEpisodes(findReplayEpisodes(timed, pauses), measures),
				measures,
				clockOffsets,
				pauses,
				soloOutings: await loadSoloOutings(input, interval.from, interval.to),
			}
		}),
})
