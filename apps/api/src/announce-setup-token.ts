// On a fresh self-hosted instance, print the link that opens the first-run wizard
// with its token. Only while no account exists: once the first Admin is created the wizard
// is locked and the token is useless. A token set in `FAUFIL_SETUP_TOKEN` is never printed,
// the operator already has it.
import { serverConfig } from '@faufil/domain'
import {
	firstAdminSetupAvailable,
	isSetupTokenGenerated,
	setupLink,
	setupToken,
} from '@faufil/shared'

export async function announceSetupToken(
	log: (line: string) => void = console.info,
): Promise<void> {
	if (!(await firstAdminSetupAvailable())) return
	const origin = serverConfig().webOrigins[0] ?? ''
	if (!isSetupTokenGenerated()) {
		log(`[setup] Aucun compte : ouvrez ${origin}/setup avec le jeton FAUFIL_SETUP_TOKEN.`)
		return
	}
	log(
		`[setup] Aucun compte : ouvrez ${setupLink(origin, setupToken())} pour créer le premier Admin.`,
	)
}
