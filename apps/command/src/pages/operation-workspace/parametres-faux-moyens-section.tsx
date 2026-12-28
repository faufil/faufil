import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmDeleteDialog } from '@/components/confirm-delete-dialog'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { parseSpawnForm } from '@/lib/fake-moyens'
import { DEFAULT_SPAWN_RADIUS, parseSpawnRadius } from '@/lib/fake-moyens-center'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

import type { AssetRow, OperationRow } from './dialogs'
import { FakeMoyensCenterMap } from './fake-moyens-center-map'
import { useSpawnCenter } from './use-spawn-center'

type FakeTracker = RouterOutputs['tracker']['list'][number]

interface FauxMoyensSectionProps {
	operation: OperationRow
	assets: AssetRow[]
	canManageOps: boolean
	readOnly: boolean
}

const DEFAULT_COUNT = '5'

export function FauxMoyensSection({
	operation,
	assets,
	canManageOps,
	readOnly,
}: FauxMoyensSectionProps) {
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const cannotEdit = !canManageOps || readOnly

	const listQuery = trpc.tracker.list.queryOptions({ operationId: operation.id })
	const { data: fakes } = useQuery(listQuery)

	const [count, setCount] = useState(DEFAULT_COUNT)
	const [radiusMeters, setRadiusMeters] = useState(DEFAULT_SPAWN_RADIUS)
	const [center, setCenter] = useSpawnCenter(operation)
	const [formError, setFormError] = useState<string | null>(null)
	// Secrets are shown once, right after a spawn — never re-listed persistently (the
	// list below deliberately doesn't render them), matching the real Trackers' model.
	const [lastSecrets, setLastSecrets] = useState<{ label: string; secret: string }[]>([])
	const [deletingFake, setDeletingFake] = useState<FakeTracker | null>(null)

	const assetNameById = new Map(assets.map((asset) => [asset.id, asset.name]))

	const spawnFakes = useMutation(
		trpc.tracker.spawnFakes.mutationOptions({
			onSuccess: (created) => {
				setLastSecrets(created.map((tracker) => ({ label: tracker.label, secret: tracker.secret })))
				queryClient.invalidateQueries({ queryKey: listQuery.queryKey })
			},
		}),
	)

	const deleteTracker = useMutation(
		trpc.tracker.delete.mutationOptions({
			onSuccess: () => {
				queryClient.invalidateQueries({ queryKey: listQuery.queryKey })
				setDeletingFake(null)
			},
		}),
	)

	function handleSpawn() {
		const parsed = parseSpawnForm({ count, radiusMeters, center })
		if (!parsed.ok) {
			setFormError(t(`workspace.parametres.fauxMoyens.errors.${parsed.error}`))
			return
		}
		setFormError(null)
		spawnFakes.mutate({ operationId: operation.id, ...parsed.value })
	}

	return (
		<div className="flex flex-col gap-5">
			<Badge variant="warning" className="w-fit">
				{t('workspace.parametres.fauxMoyens.badge')}
			</Badge>

			<Card>
				<CardHeader>
					<CardTitle>{t('workspace.parametres.fauxMoyens.spawn.title')}</CardTitle>
					<CardDescription>
						{t('workspace.parametres.fauxMoyens.spawn.description')}
					</CardDescription>
				</CardHeader>
				<CardContent className="flex flex-col gap-4">
					<div className="grid grid-cols-2 gap-4">
						<Field
							id="fake-count"
							label={t('workspace.parametres.fauxMoyens.spawn.count')}
							value={count}
							onChange={setCount}
							disabled={cannotEdit}
						/>
						<Field
							id="fake-radius"
							label={t('workspace.parametres.fauxMoyens.spawn.radius')}
							value={radiusMeters}
							onChange={setRadiusMeters}
							disabled={cannotEdit}
						/>
					</div>
					<FakeMoyensCenterMap
						center={center}
						radiusMeters={parseSpawnRadius(radiusMeters)}
						perimeter={operation.perimeter}
						disabled={cannotEdit}
						onChange={setCenter}
					/>
					{formError && (
						<p role="alert" className="text-sm text-destructive">
							{formError}
						</p>
					)}
					<Button
						type="button"
						className="w-fit"
						onClick={handleSpawn}
						disabled={cannotEdit || spawnFakes.isPending}
					>
						{t('workspace.parametres.fauxMoyens.spawn.submit')}
					</Button>

					{lastSecrets.length > 0 && (
						<Alert variant="warning" role="note" className="p-3" data-testid="fake-secrets">
							<p className="mb-2 text-sm font-medium">
								{t('workspace.parametres.fauxMoyens.secrets.title')}
							</p>
							<ul className="flex flex-col gap-1">
								{lastSecrets.map((entry) => (
									<li key={entry.secret} className="font-mono text-xs">
										<span>{entry.label}: </span>
										{entry.secret}
									</li>
								))}
							</ul>
						</Alert>
					)}
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>{t('workspace.parametres.fauxMoyens.list.title')}</CardTitle>
					<CardDescription>{t('workspace.parametres.fauxMoyens.list.description')}</CardDescription>
				</CardHeader>
				<CardContent>
					{!fakes || fakes.length === 0 ? (
						<p className="text-sm text-muted-foreground">
							{t('workspace.parametres.fauxMoyens.list.empty')}
						</p>
					) : (
						<ul className="flex flex-col divide-y">
							{fakes.map((fake: FakeTracker) => (
								<li key={fake.id} className="flex items-center justify-between gap-3 py-2">
									<div className="min-w-0">
										<p className="truncate text-sm font-medium">{fake.label}</p>
										<p className="truncate text-xs text-muted-foreground">
											{assetNameById.get(fake.assetId) ?? fake.assetId}
											{' · '}
											{fake.lastSeenAt
												? t('workspace.parametres.fauxMoyens.list.lastSeen', {
														when: new Date(fake.lastSeenAt).toLocaleString(i18n.language),
													})
												: t('workspace.parametres.fauxMoyens.list.neverSeen')}
										</p>
									</div>
									<Button
										type="button"
										variant="ghost"
										size="sm"
										disabled={cannotEdit || deleteTracker.isPending}
										onClick={() => setDeletingFake(fake)}
									>
										{t('workspace.parametres.fauxMoyens.list.delete')}
									</Button>
								</li>
							))}
						</ul>
					)}
				</CardContent>
			</Card>

			<ConfirmDeleteDialog
				open={!!deletingFake}
				onOpenChange={(open) => !open && setDeletingFake(null)}
				name={deletingFake?.label ?? ''}
				isPending={deleteTracker.isPending}
				error={deleteTracker.error}
				onConfirm={() => deletingFake && deleteTracker.mutate({ trackerId: deletingFake.id })}
			/>
		</div>
	)
}

function Field({
	id,
	label,
	value,
	onChange,
	disabled,
}: {
	id: string
	label: string
	value: string
	onChange: (value: string) => void
	disabled: boolean
}) {
	return (
		<div className="flex flex-col gap-1.5">
			<Label htmlFor={id}>{label}</Label>
			<Input
				id={id}
				value={value}
				disabled={disabled}
				onChange={(event) => onChange(event.target.value)}
				inputMode="decimal"
			/>
		</div>
	)
}
