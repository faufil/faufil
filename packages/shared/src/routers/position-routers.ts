// The `position` router, split across files because `position.ts` is at its size limit.
import { mergeRouters } from '../trpc'
import { positionRouter } from './position'
import { positionAverageSpeedRouter } from './position-average-speed'
import { positionCoverageRouter } from './position-coverage'
import { positionEstimateMinutesRouter } from './position-estimate-policy'

export const positionRouters = mergeRouters(
	positionRouter,
	positionAverageSpeedRouter,
	positionEstimateMinutesRouter,
	positionCoverageRouter,
)
