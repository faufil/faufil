// A single constant, identical for a self-hosted instance: the
// documentation is public and common, never instance-specific.
export const DOCS_BASE_URL = 'https://docs.faufil.org'

// The App Coordination section's landing page, opened by the header's permanent help icon.
export const COMMAND_APP_DOCS_URL = `${DOCS_BASE_URL}/app-coordination`

// per-notion "En savoir plus" targets, keyed by whichever of
// HelpHint's own `term`/`i18nKey` identifies the notion (the two namespaces never
// collide). Checked against the built site (`pnpm build` under apps/docs); feature
// pages keep old addresses via a `slug`. A notion absent here is one no page
// treats yet: a missing link beats one to a page that says nothing.
export const HELP_LEARN_MORE_URL: Partial<Record<string, string>> = {
	'zone-interdite': `${DOCS_BASE_URL}/carte/zones#à-quoi-ça-sert`,
	'operationMembers.rolesHint': `${DOCS_BASE_URL}/concepts/roles-visibilite#rôle-dopération`,
	'organizationMembers.roleHelp': `${DOCS_BASE_URL}/concepts/roles-visibilite#rôle-dorganisation`,
	fraicheur: `${DOCS_BASE_URL}/equipe/moyens-et-equipes#suivre-le-dernier-contact`,
	'workspace.routing.help': `${DOCS_BASE_URL}/pilotage/routage`,
}
