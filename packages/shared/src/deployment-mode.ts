// The one switch that tells the two deployment tiers apart for
// account-creation policy. Self-hosted (`docker compose up`) exposes a
// users-empty-gated first-run `/setup` wizard; cloud managé is fully
// invite-only (waitlist → Faufil provisioning), no self-serve entry at all.
//
// Default is `self-hosted`, deliberately safe-by-default: a cloud instance that
// forgets `FAUFIL_DEPLOYMENT_MODE=cloud` inherits self-hosted behaviour, but since
// it already has accounts the `/setup` wizard is locked (see setupRouter), so
// signup stays closed either way. No misconfiguration can accidentally open a
// public signup.
import { serverConfig } from '@faufil/domain'

export type DeploymentMode = 'self-hosted' | 'cloud'

export function getDeploymentMode(): DeploymentMode {
	return serverConfig().deploymentMode
}

export function isSelfHosted(): boolean {
	return getDeploymentMode() === 'self-hosted'
}

export function isCloud(): boolean {
	return getDeploymentMode() === 'cloud'
}
