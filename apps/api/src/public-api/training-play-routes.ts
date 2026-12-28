// Playing a training Operation through `/v1`. The Application makes its
// Personnages act, then closes or deletes the Operation. Only an Operation this
// Application created for this person answers; any other one is 404.
import { generateId } from '@faufil/domain'

import { route } from './route'
import {
	type TrainingAction,
	trainingActionBodySchema,
	trainingActionResultSchema,
	trainingOperationClosedSchema,
	trainingOperationDeletedSchema,
	trainingOperationPathSchema,
} from './training-action-schemas'
import { characterCaller } from './training-character'
import { trainingStateRoutes, withError } from './training-state'
import { type InternalCaller, applicationProcedure } from './trpc'

const OPERATION = '/training-operations/{id}'

// After the closure, a gesture answers 409.
const actionMeta = withError(
	route(
		'training:write',
		`${OPERATION}/characters/{characterId}/actions`,
		'Make a character act: one gesture of the App Terrain.',
		'training',
		'POST',
	),
	409,
)

type Gesture = { character: InternalCaller; operationId: string }
type Result = { id: string | null }

function sendMessage(
	{ character, operationId }: Gesture,
	action: Extract<TrainingAction, { type: 'message' }>,
) {
	return character.message.send({
		operationId,
		targetType: action.to,
		targetTeamId: action.teamId,
		targetAssetId: action.assetId,
		text: action.text,
		urgent: action.urgent,
	})
}

// The App Terrain's procedure for each gesture, as the Personnage.
async function perform(gesture: Gesture, action: TrainingAction): Promise<Result> {
	const { character, operationId } = gesture
	switch (action.type) {
		case 'positions':
			await character.position.reportBatch({
				operationId,
				readings: action.readings.map((reading) => ({
					...reading,
					capturedAt: new Date(reading.capturedAt),
				})),
			})
			return { id: null }
		case 'message':
			return { id: (await sendMessage(gesture, action)).id }
		case 'raiseSos':
			return { id: (await character.alert.raiseSos({ operationId })).id }
		case 'liftSos':
			await character.alert.lift({ id: action.alertId })
			return { id: null }
		case 'setStatus':
			await character.asset.setMyStatus({ operationId, statusId: action.statusId })
			return { id: null }
		case 'acceptDispatch':
			await character.poiAssignment.acknowledge({ id: action.dispatchId })
			return { id: null }
		case 'arrive':
			await character.poiAssignment.markArrived({ id: action.dispatchId })
			return { id: null }
		case 'startSoloOuting': {
			const { type, ...durations } = action
			return { id: (await character.soloOuting.start({ operationId, ...durations })).id }
		}
		case 'checkIn':
			await character.soloOuting.checkIn({ id: action.soloOutingId, clientId: generateId() })
			return { id: null }
		case 'endSoloOuting':
			await character.soloOuting.end({ id: action.soloOutingId })
			return { id: null }
	}
}

export const trainingPlayRoutes = {
	...trainingStateRoutes,
	actTrainingCharacter: applicationProcedure
		.meta(actionMeta)
		.input(trainingActionBodySchema)
		.output(trainingActionResultSchema)
		.mutation(async ({ ctx, input }) => {
			const character = await characterCaller(
				ctx.application,
				ctx.internal,
				input.id,
				input.characterId,
			)
			return perform({ character, operationId: input.id }, input.action)
		}),

	closeTrainingOperation: applicationProcedure
		.meta(
			route(
				'training:write',
				`${OPERATION}/close`,
				'Close a training Operation.',
				'training',
				'POST',
			),
		)
		.input(trainingOperationPathSchema)
		.output(trainingOperationClosedSchema)
		.mutation(async ({ ctx, input }) => {
			await ctx.internal.training.requireOwn({ operationId: input.id })
			await ctx.internal.operation.update({ id: input.id, status: 'CLOSED' })
			return { status: 'CLOSED' as const }
		}),

	deleteTrainingOperation: applicationProcedure
		.meta(
			route(
				'training:write',
				OPERATION,
				'Delete a training Operation and its characters.',
				'training',
				'DELETE',
			),
		)
		.input(trainingOperationPathSchema)
		.output(trainingOperationDeletedSchema)
		.mutation(async ({ ctx, input }) => {
			await ctx.internal.training.requireOwn({ operationId: input.id })
			await ctx.internal.operation.delete({ id: input.id })
			return { deleted: true as const }
		}),
}
