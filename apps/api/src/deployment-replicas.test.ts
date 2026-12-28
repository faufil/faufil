import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

// Guards `infra/k8s/api.yaml`'s `replicas: 1` — load-bearing, not a default.
// Two independent reasons, either one enough on its own:
//   1. The `api-uploads` PVC is ReadWriteOnce — a second pod can't mount it.
//   2. The realtime event bus (`packages/realtime/src/event-bus.ts`) is a Node
//      EventEmitter, process-local. A second replica would deliver a live mutation only
//      to the SSE clients connected to that same pod — realtime breaks *silently*, with
//      data landing correctly in Postgres and only the live push lost. Observed for real
//      during the 2026-08-25 audit.
// A comment alone protects only the reader who opens the file. This is the executable
// guard: someone (human or agent) will eventually remove the constraint in good faith
// while making room, and this test is what catches it, with its own reason attached —
// same precedent as the migrations-journal `when`-ordering test.
//
// A pure file read against the manifest actually applied in production (no cluster, no
// database) — runs in the plain unit pass.
const API_MANIFEST_PATH = join(__dirname, '../../../infra/k8s/api.yaml')

function readApiDeploymentReplicas(): number {
	const manifest = readFileSync(API_MANIFEST_PATH, 'utf-8')
	const documents = manifest.split(/^---\s*$/m)
	const deploymentDoc = documents.find(
		(doc) => /^kind:\s*Deployment\s*$/m.test(doc) && /^\s*name:\s*api\s*$/m.test(doc),
	)
	if (!deploymentDoc) {
		throw new Error(
			`No "kind: Deployment" named "api" found in ${API_MANIFEST_PATH} — has it been renamed or split?`,
		)
	}
	const match = deploymentDoc.match(/^\s*replicas:\s*(\d+)\s*$/m)
	if (!match) {
		throw new Error(`No "replicas:" field found on the api Deployment in ${API_MANIFEST_PATH}`)
	}
	return Number(match[1])
}

describe('infra/k8s/api.yaml', () => {
	it('keeps the api Deployment at exactly one replica', () => {
		const replicas = readApiDeploymentReplicas()
		expect(
			replicas,
			`infra/k8s/api.yaml declares replicas: ${replicas} for the api Deployment, but it must stay at exactly 1. Two independent reasons, either one alone is enough: (1) the api-uploads PVC is ReadWriteOnce — a second pod can't mount it; (2) the realtime event bus (packages/realtime/src/event-bus.ts) is a process-local Node EventEmitter — a second replica delivers a live mutation only to the SSE clients connected to that same pod, breaking realtime silently while the data lands correctly in Postgres. Move the event bus out of process memory before changing this.`,
		).toBe(1)
	})
})
