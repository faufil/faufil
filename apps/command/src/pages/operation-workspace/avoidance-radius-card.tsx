import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { Card, CardContent } from '@/components/ui/card'
import { HelpHint } from '@/components/ui/help-hint'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { useTRPC } from '@/lib/trpc'

import type { OperationRow } from './dialogs'

// A switched-on distance runs from 1 to 20 000 m (updateOperationInputSchema
// takes 0 to 20 000, 0 being « off »). The column's own default is 10 m.
const radiusSchema = z.number().int().min(1).max(20_000)
const DEFAULT_RADIUS_METERS = 10

const storageKey = (operationId: string) => `navis.avoidanceRadius.${operationId}`

// The last distance used in this browser session, so switching off then on again comes
// back to it. A convenience only: without storage, the default is used.
function rememberedRadius(operationId: string): number {
	try {
		const stored = Number(window.sessionStorage.getItem(storageKey(operationId)))
		return radiusSchema.safeParse(stored).success ? stored : DEFAULT_RADIUS_METERS
	} catch {
		return DEFAULT_RADIUS_METERS
	}
}

function rememberRadius(operationId: string, radius: number) {
	try {
		window.sessionStorage.setItem(storageKey(operationId), String(radius))
	} catch {
		// Private window or blocked storage: the default will do.
	}
}

// « Contourner les POI dangereux »: itineraries keep at least this distance from a POI
// flagged dangerous. Off is stored as 0. A distance out of range stays in the field with
// its reason, and nothing is sent.
export function AvoidanceRadiusCard({
	operation,
	disabled,
}: {
	operation: OperationRow
	disabled: boolean
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const updateOperation = useMutation(
		trpc.operation.update.mutationOptions({
			onSuccess: () =>
				queryClient.invalidateQueries({
					queryKey: trpc.operation.get.queryKey({ id: operation.id }),
				}),
		}),
	)
	const saved = operation.dangerousPoiAvoidanceRadiusMeters
	const enabled = saved > 0
	const shownRadius = enabled ? saved : rememberedRadius(operation.id)
	const [draft, setDraft] = useState(String(shownRadius))
	const [refused, setRefused] = useState(false)
	useEffect(() => {
		if (saved > 0) rememberRadius(operation.id, saved)
		setDraft(String(saved > 0 ? saved : rememberedRadius(operation.id)))
		setRefused(false)
	}, [saved, operation.id])

	function send(radius: number) {
		updateOperation.mutate({ id: operation.id, dangerousPoiAvoidanceRadiusMeters: radius })
	}

	function commit() {
		const parsed = radiusSchema.safeParse(Number(draft))
		if (draft.trim() === '' || !parsed.success) return setRefused(true)
		setRefused(false)
		if (parsed.data !== saved) send(parsed.data)
	}

	function toggle(on: boolean) {
		if (!on) return send(0)
		const radius = rememberedRadius(operation.id)
		setDraft(String(radius))
		send(radius)
	}

	const label = t('workspace.parametres.dangerousPoiAvoidance')
	const busy = disabled || updateOperation.isPending
	return (
		<Card>
			<CardContent className="flex items-start justify-between gap-4">
				<div className="flex min-w-0 flex-col gap-0.5">
					<span className="flex items-center gap-1.5 text-sm font-medium">
						{label}
						<HelpHint i18nKey="workspace.parametres.dangerousPoiAvoidanceRadiusHelp" />
					</span>
					<span className="max-w-md text-xs text-muted-foreground">
						{t('workspace.parametres.dangerousPoiAvoidanceDescription')}
					</span>
				</div>
				<div className="flex shrink-0 flex-col items-end gap-1">
					<div className="flex items-center gap-3">
						<div className="flex items-center gap-1.5">
							<Input
								type="number"
								min={1}
								max={20_000}
								value={draft}
								disabled={busy || !enabled}
								aria-label={t('workspace.parametres.dangerousPoiAvoidanceRadius')}
								aria-invalid={refused || undefined}
								onChange={(event) => setDraft(event.target.value)}
								onBlur={commit}
								className="w-24 text-right"
							/>
							<span className="text-xs text-muted-foreground">
								{t('workspace.parametres.meters')}
							</span>
						</div>
						<Switch checked={enabled} disabled={busy} aria-label={label} onCheckedChange={toggle} />
					</div>
					{refused && (
						<p className="text-xs text-destructive" role="alert">
							{t('workspace.parametres.dangerousPoiAvoidanceRadiusRange')}
						</p>
					)}
				</div>
			</CardContent>
		</Card>
	)
}
