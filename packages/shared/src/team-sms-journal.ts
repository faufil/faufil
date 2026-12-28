// The Journal line for a change to the Operation's SMS settings.
// It says what changed, never the number itself.
import type { TeamSmsSettings } from '@faufil/domain'

const onOff = (on: boolean) => (on ? 'activés' : 'désactivés')

export function describeTeamSmsChanges(
	before: TeamSmsSettings,
	after: TeamSmsSettings,
): string | null {
	const lines: string[] = []
	if (after.enabled !== before.enabled) lines.push(`SMS de l'équipe : ${onOff(after.enabled)}.`)
	if (after.teammatesEnabled !== before.teammatesEnabled) {
		lines.push(`SMS entre équipiers : ${onOff(after.teammatesEnabled)}.`)
	}
	if (after.number !== before.number) {
		lines.push(`Numéro pour les SMS de l'équipe : ${after.number ? 'modifié' : 'retiré'}.`)
	}
	if (after.name !== before.name) {
		lines.push(`Nom affiché pour les SMS : ${after.name ? `« ${after.name} »` : 'retiré'}.`)
	}
	return lines.length ? lines.join(' ') : null
}
