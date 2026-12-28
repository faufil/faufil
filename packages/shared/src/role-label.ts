// The French name of a role, as the interface shows it, for the Journal and
// the instance register: « Membre », never the stored code MEMBER. The table is the
// UI's own (`common.role` in @faufil/i18n), so the two never drift. Technical fields
// (`targetLabel`, metadata) keep the code.
import type { OperationRole, OrganizationRole } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'

const french = createI18nInstance('fr')

export function roleLabel(role: OperationRole | OrganizationRole): string {
	return french.t(`common.role.${role}`)
}
