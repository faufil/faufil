import { type OrganizationRole, organizationRoleSchema } from '@faufil/domain'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Info } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { HelpHint } from '@/components/ui/help-hint'
import { Select } from '@/components/ui/select'
import { useTRPC } from '@/lib/trpc'

const key = 'instanceAdmin.agents.organizationsPicker'
const ROLES = organizationRoleSchema.options

// Organization id → the Role it is ticked with.
export type OrganizationSelection = ReadonlyMap<string, OrganizationRole>

export interface AdminOrganization {
	id: string
	name: string
}

// Only an Organization's Admin brings an Agent into it: the picker lists the
// Organizations where the person is Admin, the server checks it again on each add.
export function useAdminOrganizations(excludeIds: readonly string[] = []): AdminOrganization[] {
	const trpc = useTRPC()
	const { data } = useQuery(trpc.organization.list.queryOptions())
	return (data ?? [])
		.filter((org) => org.myRole === 'ADMIN' && !excludeIds.includes(org.id))
		.map(({ id, name }) => ({ id, name }))
		.sort((a, b) => a.name.localeCompare(b.name))
}

// One `organizationAgent.add` per ticked Organization. A refusal does not stop the
// others: the key must still reach the « Brancher » dialog.
export function useJoinOrganizations() {
	const trpc = useTRPC()
	const add = useMutation(trpc.organizationAgent.add.mutationOptions())
	return async function join(
		agentUserId: string,
		organizations: readonly AdminOrganization[],
		selection: OrganizationSelection,
	): Promise<{ joined: { name: string; role: OrganizationRole }[]; failed: string[] }> {
		const joined: { name: string; role: OrganizationRole }[] = []
		const failed: string[] = []
		for (const org of organizations) {
			const role = selection.get(org.id)
			if (!role) continue
			try {
				await add.mutateAsync({ organizationId: org.id, agentUserId, role })
				joined.push({ name: org.name, role })
			} catch {
				failed.push(org.name)
			}
		}
		return { joined, failed }
	}
}

// (mockup agents-15) — « Entrer dans vos Organisations »: one line per Organization,
// a box to tick and its Role d'Organisation.
export function AgentOrganizationsPicker({
	organizations,
	selection,
	onChange,
}: {
	organizations: readonly AdminOrganization[]
	selection: OrganizationSelection
	onChange: (selection: OrganizationSelection) => void
}) {
	const { t } = useTranslation()

	function update(id: string, role: OrganizationRole | null) {
		const next = new Map(selection)
		if (role) next.set(id, role)
		else next.delete(id)
		onChange(next)
	}

	return (
		<fieldset className="flex flex-col gap-2">
			<legend className="mb-2 text-sm font-medium">{t(`${key}.title`)}</legend>
			{organizations.length === 0 ? (
				<p className="text-sm text-muted-foreground">{t(`${key}.none`)}</p>
			) : (
				<ul className="divide-y rounded-lg border">
					{organizations.map((org) => {
						const role = selection.get(org.id)
						const boxId = `agent-org-${org.id}`
						return (
							<li key={org.id} className="flex items-center gap-3 px-3 py-2.5">
								<input
									id={boxId}
									type="checkbox"
									className="size-4 shrink-0 accent-primary"
									checked={role !== undefined}
									onChange={(event) => update(org.id, event.target.checked ? 'EDITOR' : null)}
								/>
								<label htmlFor={boxId} className="flex min-w-0 flex-1 flex-col">
									<span className="truncate text-sm font-medium">{org.name}</span>
									<span className="text-xs text-muted-foreground">{t(`${key}.youAreAdmin`)}</span>
								</label>
								{role ? (
									<Select
										aria-label={t(`${key}.roleLabel`, { name: org.name })}
										value={role}
										onChange={(event) =>
											update(org.id, organizationRoleSchema.parse(event.target.value))
										}
										className="w-36"
									>
										{ROLES.map((value) => (
											<option key={value} value={value}>
												{t(`common.role.${value}`)}
											</option>
										))}
									</Select>
								) : null}
							</li>
						)
					})}
				</ul>
			)}
			<p className="flex items-center gap-1 text-xs text-muted-foreground">
				{t(`${key}.rolesLine`)}
				<HelpHint i18nKey={`${key}.rolesHelp`} />
			</p>
			<p className="flex items-center gap-1.5 text-xs text-muted-foreground">
				<Info className="size-3.5 shrink-0" aria-hidden />
				{t(`${key}.otherOrganizations`)}
			</p>
		</fieldset>
	)
}
