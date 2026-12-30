import {
	type LoadLevel,
	SERVER_LOAD_THRESHOLDS,
	type ServerLoadResource,
	classifyUsagePercent,
} from '@faufil/domain'

// The one colour rule: the sentence, the bar and the curve of a resource all take the level
// of its current percentage. A past peak colours nothing.
export function currentLevel(
	resource: ServerLoadResource,
	percent: number | null | undefined,
): LoadLevel {
	if (percent === null || percent === undefined) return 'ok'
	return classifyUsagePercent(percent, SERVER_LOAD_THRESHOLDS[resource])
}
