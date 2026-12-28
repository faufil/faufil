import {
	type OperationRole,
	type OrganizationRole,
	operationRoleSchema,
	organizationRoleSchema,
} from '@faufil/domain'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Building2, History, Info, Map as MapIcon, Plus, Power } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Select } from '@/components/ui/select'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'
import { cn } from '@/lib/utils'

import { formatAgo } from './admin-pills'

type Detail = RouterOutputs['instanceAgent']['get']
const key = 'instanceAdmin.agents.fiche'
// An Operation role the fiche can set: ACTEUR is the Field App's own.
const OPERATION_ROLES = operationRoleSchema.options.filter((role) => role !== 'ACTEUR')

function FicheCard({
	title,
	action,
	children,
}: {
	title: string
	action?: ReactNode
	children: ReactNode
}) {
	return (
		<Card>
			<CardContent className="flex flex-col gap-3">
				<div className="flex items-center justify-between gap-2">
					<h3 className="font-semibold">{title}</h3>
					{action}
				</div>
				{children}
			</CardContent>
		</Card>
	)
}

function RoleSelect<Role extends string>({
	label,
	value,
	roles,
	disabled,
	onChange,
}: {
	label: string
	value: Role
	roles: readonly Role[]
	disabled: boolean
	onChange: (role: Role) => void
}) {
	const { t } = useTranslation()
	return (
		<Select
			aria-label={label}
			value={value}
			disabled={disabled}
			onChange={(event) => onChange(event.target.value as Role)}
			className="w-36"
		>
			{(roles.includes(value) ? roles : [value, ...roles]).map((role) => (
				<option key={role} value={role}>
					{t(`common.role.${role}`)}
				</option>
			))}
		</Select>
	)
}

// (mockup agents-19) — Organisations then their Opérations, each with its Role. The
// Role can be changed only where the person is Admin (`canManage`).
export function AccessCard({ agent, onJoin }: { agent: Detail; onJoin: () => void }) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const onSuccess = () => {
		void queryClient.invalidateQueries({ queryKey: trpc.instanceAgent.get.queryKey() })
		void queryClient.invalidateQueries({ queryKey: trpc.instanceAgent.list.queryKey() })
	}
	const orgRole = useMutation(trpc.organizationMember.updateRole.mutationOptions({ onSuccess }))
	const orgRemove = useMutation(trpc.organizationMember.remove.mutationOptions({ onSuccess }))
	const opRole = useMutation(trpc.operationMember.updateRole.mutationOptions({ onSuccess }))
	const pending = orgRole.isPending || orgRemove.isPending || opRole.isPending
	const failed = orgRole.isError || orgRemove.isError || opRole.isError
	const userId = agent.userId

	const setOrgRole = (organizationId: string, role: OrganizationRole) =>
		orgRole.mutate({ organizationId, userId, role })
	const setOpRole = (operationId: string, role: OperationRole) =>
		opRole.mutate({ operationId, userId, role })

	return (
		<FicheCard
			title={t(`${key}.access`)}
			action={
				agent.disabled ? null : (
					<Button variant="ghost" size="sm" onClick={onJoin}>
						<Plus aria-hidden />
						{t('instanceAdmin.agents.menu.join')}
					</Button>
				)
			}
		>
			{agent.organizations.length === 0 ? (
				<p className="text-sm text-muted-foreground">{t('instanceAdmin.agents.noOrganization')}</p>
			) : (
				<table className="w-full text-sm">
					<thead>
						<tr className="border-b text-left text-xs">
							<th scope="col" className="py-2 font-semibold">
								{t(`${key}.where`)}
							</th>
							<th scope="col" className="py-2 font-semibold">
								{t(`${key}.role`)}
							</th>
							<th scope="col">
								<span className="sr-only">{t('instanceAdmin.table.actions')}</span>
							</th>
						</tr>
					</thead>
					<tbody className="divide-y">
						{agent.organizations.map((org) => (
							<OrganizationRows
								key={org.id ?? 'dissolved'}
								org={org}
								pending={pending}
								onOrgRole={setOrgRole}
								onRemove={(organizationId) => orgRemove.mutate({ organizationId, userId })}
								onOpRole={setOpRole}
							/>
						))}
					</tbody>
				</table>
			)}
			{failed && (
				<p role="alert" className="text-sm text-destructive">
					{t('common.mutationError')}
				</p>
			)}
			<p className="flex items-center gap-1.5 text-xs text-muted-foreground">
				<Info className="size-3.5 shrink-0" aria-hidden />
				{t(`${key}.observerHint`)}
			</p>
		</FicheCard>
	)
}

function OrganizationRows({
	org,
	pending,
	onOrgRole,
	onRemove,
	onOpRole,
}: {
	org: Detail['organizations'][number]
	pending: boolean
	onOrgRole: (organizationId: string, role: OrganizationRole) => void
	onRemove: (organizationId: string) => void
	onOpRole: (operationId: string, role: OperationRole) => void
}) {
	const { t } = useTranslation()
	const name = org.name ?? t(`${key}.dissolved`)
	const orgId = org.id
	return (
		<>
			<tr>
				<td className="py-2">
					<span className="flex items-center gap-2 font-medium">
						<Building2 className="size-4 text-muted-foreground" aria-hidden />
						{name}
					</span>
				</td>
				<td className="py-2">
					{org.role && orgId ? (
						<RoleSelect
							label={t(`${key}.roleOf`, { name })}
							value={org.role}
							roles={organizationRoleSchema.options}
							disabled={!org.canManage || pending}
							onChange={(role) => onOrgRole(orgId, role)}
						/>
					) : (
						<span className="text-muted-foreground">{t(`${key}.notMember`)}</span>
					)}
				</td>
				<td className="py-2">
					{org.role && orgId && org.canManage ? (
						<Button
							variant="link"
							size="sm"
							className="text-destructive"
							disabled={pending}
							onClick={() => onRemove(orgId)}
						>
							{t(`${key}.remove`)}
						</Button>
					) : null}
				</td>
			</tr>
			{org.operations.map((operation) => (
				<tr key={operation.id}>
					<td className="py-2 pl-6">
						<span className="flex items-center gap-2">
							<MapIcon className="size-4 text-muted-foreground" aria-hidden />
							{operation.name}
						</span>
					</td>
					<td className="py-2">
						<RoleSelect
							label={t(`${key}.roleOf`, { name: operation.name })}
							value={operation.role}
							roles={OPERATION_ROLES}
							disabled={!operation.canManage || pending}
							onChange={(role) => onOpRole(operation.id, role)}
						/>
					</td>
					<td className="py-2">
						{operation.canManage && operation.role !== 'OBSERVER' ? (
							<Button
								variant="link"
								size="sm"
								disabled={pending}
								onClick={() => onOpRole(operation.id, 'OBSERVER')}
							>
								{t(`${key}.makeObserver`)}
							</Button>
						) : null}
					</td>
				</tr>
			))}
		</>
	)
}

// The Journal entries and the refused calls, newest first, the refusals in red.
export function RecentActionsCard({ agent }: { agent: Detail }) {
	const { t } = useTranslation()
	const lines = [
		...agent.recentLogEntries.map((entry) => ({
			id: entry.id,
			at: entry.createdAt,
			where: entry.operationName,
			what: entry.content,
			refused: false,
		})),
		...agent.refusedCalls.map((call) => ({
			id: call.id,
			at: call.createdAt,
			where: '',
			what: t(`${key}.refused`, { path: call.path ?? '?' }),
			refused: true,
		})),
	]
		.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
		.slice(0, 10)

	return (
		<FicheCard title={t(`${key}.recent`)}>
			{lines.length === 0 ? (
				<p className="text-sm text-muted-foreground">{t(`${key}.noRecent`)}</p>
			) : (
				<ul className="divide-y text-sm">
					{lines.map((line) => (
						<li
							key={line.id}
							className={cn(
								'grid grid-cols-[7rem_10rem_1fr] gap-3 py-2',
								line.refused && 'text-destructive',
							)}
						>
							<span className={line.refused ? undefined : 'text-muted-foreground'}>
								{formatAgo(t, line.at)}
							</span>
							<span className="truncate">{line.where}</span>
							<span className="min-w-0 break-words">{line.what}</span>
						</li>
					))}
				</ul>
			)}
			<Link to="/instance-admin/journal/registry" className="w-fit text-sm text-primary underline">
				{t(`${key}.allInRegistry`)}
			</Link>
		</FicheCard>
	)
}

export function KeyCard({
	agent,
	pending,
	onNewKey,
}: {
	agent: Detail
	pending: boolean
	onNewKey: () => void
}) {
	const { t, i18n } = useTranslation()
	const live = agent.key
	const facts: [string, string][] = live
		? [
				[t(`${key}.key`), `${live.start ?? ''}…${live.lastFour ?? ''}`],
				[
					t(`${key}.keyCreated`),
					new Date(live.createdAt).toLocaleDateString(i18n.language, {
						day: 'numeric',
						month: 'short',
					}),
				],
				[t(`${key}.keyLastUsed`), formatAgo(t, live.lastUsedAt, 'instanceAdmin.agents.never')],
			]
		: []
	return (
		<FicheCard title={t(`${key}.key`)}>
			{live ? (
				<dl className="flex flex-col gap-1.5 text-sm">
					{facts.map(([label, value]) => (
						<div key={label} className="flex justify-between gap-3">
							<dt className="text-muted-foreground">{label}</dt>
							<dd className={label === t(`${key}.key`) ? 'font-mono' : undefined}>{value}</dd>
						</div>
					))}
				</dl>
			) : (
				<p className="text-sm text-muted-foreground">{t(`${key}.noKey`)}</p>
			)}
			{agent.disabled ? null : (
				<div className="flex flex-col gap-1.5">
					<Button
						variant="outline"
						size="sm"
						className="w-fit"
						disabled={pending}
						onClick={onNewKey}
					>
						<History aria-hidden />
						{t('instanceAdmin.agents.menu.newKey')}
					</Button>
					<p className="text-xs text-muted-foreground">{t(`${key}.newKeyHint`)}</p>
				</div>
			)}
		</FicheCard>
	)
}

export function DisableCard({
	agent,
	pending,
	onDisable,
	onEnable,
}: {
	agent: Detail
	pending: boolean
	onDisable: () => void
	onEnable: () => void
}) {
	const { t } = useTranslation()
	return (
		<FicheCard title={t(agent.disabled ? `${key}.enableTitle` : `${key}.disableTitle`)}>
			<p className="text-sm text-muted-foreground">
				{t(agent.disabled ? `${key}.enableHint` : `${key}.disableHint`)}
			</p>
			{agent.disabled ? (
				<Button variant="outline" size="sm" className="w-fit" disabled={pending} onClick={onEnable}>
					<Power aria-hidden />
					{t('instanceAdmin.agents.menu.enable')}
				</Button>
			) : (
				<Button variant="outline" size="sm" className="w-fit text-destructive" onClick={onDisable}>
					<Power aria-hidden />
					{t('instanceAdmin.agents.menu.disable')}
				</Button>
			)}
		</FicheCard>
	)
}
