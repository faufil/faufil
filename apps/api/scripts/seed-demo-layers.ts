// §5 — calques de référence + lot d'import posés par
// `seed-demo-operation.ts`, extraits de ce fichier pour rester sous le
// ratchet de check-file-size.mjs. Les calques et le lot ne sont plus des
// constantes en dur ici — ils viennent du scénario YAML chargé par demo-scenario.ts.
// Ce fichier ne garde que la pose (les appels tRPC), déterministe et testable sans
// réseau via `layersPendingCreation`.

import type { CreateImportBatchInput } from '@faufil/domain'
import type { AppRouter } from '@faufil/shared'
import type { TRPCClient } from '@trpc/client'
import type { DemoScenarioLayer } from './demo-scenario'

// Pure — which of `layers` still need creating given the Organization's existing catalog,
// matched by name. Extracted from `poseMapLayers` so the dedup rule is unit-testable
// without a client.
export function layersPendingCreation(
	existing: Array<{ name: string }>,
	layers: DemoScenarioLayer[],
): DemoScenarioLayer[] {
	const existingNames = new Set(existing.map((layer) => layer.name))
	return layers.filter((layer) => !existingNames.has(layer.name))
}

// The layer catalog belongs to the Organization
// (mapLayerTemplate — the Template tier), not the disposable Operation created
// afterward: a re-run (--force, which creates a second Operation) must not duplicate
// the catalog. Dedup by name happens regardless of --force. Returns how many were
// actually created, for the run's final summary. The Operation created right after
// this call receives its own copy of these templates automatically, via
// operation.create's Template→copy transaction — no separate pose step
// for the Operation tier.
export async function poseMapLayers(
	client: TRPCClient<AppRouter>,
	organizationId: string,
	organizationName: string,
	layers: DemoScenarioLayer[],
): Promise<number> {
	const existingLayers = await client.mapLayerTemplate.list.query({ organizationId })
	const pending = layersPendingCreation(existingLayers, layers)
	for (const layer of pending) {
		await client.mapLayerTemplate.create.mutate({
			organizationId,
			name: layer.name,
			sourceLabel: layer.sourceLabel,
			urlTemplate: layer.urlTemplate,
			attribution: layer.attribution,
			defaultOpacity: layer.defaultOpacity,
		})
	}
	console.log(
		pending.length > 0
			? `${pending.length} calque(s) posé(s) sur l'Organisation ${organizationName} (${existingLayers.length + pending.length}/${layers.length} au total)`
			: `Catalogue de calques déjà complet sur l'Organisation ${organizationName} (aucun ajout)`,
	)
	return pending.length
}

// Un lot d'import : des POI/Zones dépêchables (importBatchId non
// nul), distincts de ceux posés à la main (importBatchId null). Même créations
// transactionnelles que le flux d'import réel (importBatch.create prend directement les
// features, le domaine ne prévoit pas de chemin séparé « ajouter au lot »).
export async function poseImportBatch(
	client: TRPCClient<AppRouter>,
	operationId: string,
	input: Omit<CreateImportBatchInput, 'operationId'>,
) {
	const importBatch = await client.importBatch.create.mutate({ operationId, ...input })
	console.log(
		`Lot d'import « ${importBatch.name} » posé : ${input.pois.length} POI, ${input.zones.length} Zone(s) importés`,
	)
	return importBatch
}
