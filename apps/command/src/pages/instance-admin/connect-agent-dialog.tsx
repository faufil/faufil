import type { OrganizationRole } from '@faufil/domain'
import { useQuery } from '@tanstack/react-query'
import { Activity, CircleCheck, Globe, History, Plug, SquareTerminal } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { API_URL } from '@/lib/runtime-config'
import { useTRPC } from '@/lib/trpc'

import { CopyButton, SecretOnce, shortSecret } from './secret-once'

const key = 'instanceAdmin.agents.connect'
const WAIT_INTERVAL_MS = 5_000

export function mcpAddress(apiUrl: string): string {
	return `${apiUrl.replace(/\/+$/, '')}/mcp`
}

export interface ConnectTarget {
	userId: string
	name: string
	organizations: readonly { name: string; role: OrganizationRole }[]
	lastUsedAt: Date | string | null
	// The clear key, when it was just issued: the only moment it exists.
	key: string | null
	// Organizations « Créer et brancher » could not bring the Agent into.
	failedOrganizations?: readonly string[]
}

// (mockups agents-16 to agents-18) — « Brancher » : the key once, then what each kind
// of MCP client needs, ready to copy. Without a key (opened from the ⋯ or the fiche), the
// commands carry « <clé> » and « Nouvelle clé » issues one.
export function ConnectAgentDialog({
	target,
	onClose,
	onNewKey,
	newKeyPending,
}: {
	target: ConnectTarget | null
	onClose: () => void
	onNewKey: () => void
	newKeyPending: boolean
}) {
	const { t } = useTranslation()
	const [copiedConfirmed, setCopiedConfirmed] = useState(false)
	const issuedKey = target?.key ?? null

	useEffect(() => {
		if (issuedKey) setCopiedConfirmed(false)
	}, [issuedKey])

	const address = mcpAddress(API_URL)
	const shown = issuedKey ? shortSecret(issuedKey) : t(`${key}.keyPlaceholder`)
	const full = issuedKey ?? t(`${key}.keyPlaceholder`)
	const command = (value: string) =>
		`claude mcp add --transport http faufil \\\n  ${address} \\\n  --header "Authorization: Bearer ${value}"`

	return (
		<Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
			<DialogContent className="sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>{t(`${key}.title`, { name: target?.name ?? '' })}</DialogTitle>
					<DialogDescription>
						{target && target.organizations.length > 0
							? t(`${key}.joined`, {
									list: target.organizations
										.map((org) =>
											t(`${key}.joinedItem`, {
												name: org.name,
												role: t(`common.role.${org.role}`),
											}),
										)
										.join(', '),
								})
							: t(`${key}.noOrganization`)}
					</DialogDescription>
				</DialogHeader>

				{target?.failedOrganizations?.length ? (
					<p role="alert" className="text-sm text-destructive">
						{t(`${key}.failedOrganizations`, { names: target.failedOrganizations.join(', ') })}
					</p>
				) : null}

				{issuedKey ? (
					<SecretOnce secret={issuedKey} />
				) : (
					<div className="flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm">
						<span className="flex-1">{t(`${key}.noKey`)}</span>
						<Button variant="outline" size="sm" disabled={newKeyPending} onClick={onNewKey}>
							<History aria-hidden />
							{t('instanceAdmin.agents.menu.newKey')}
						</Button>
					</div>
				)}

				<Tabs defaultValue="claude-code" className="gap-3">
					<h3 className="text-sm font-semibold">{t(`${key}.clientTitle`)}</h3>
					<TabsList className="h-10 [&_svg]:size-4 max-sm:h-auto max-sm:w-full max-sm:[&>button]:whitespace-normal">
						<TabsTrigger value="claude-code">
							<SquareTerminal aria-hidden />
							{t(`${key}.tabs.claudeCode`)}
						</TabsTrigger>
						<TabsTrigger value="connector">
							<Globe aria-hidden />
							{t(`${key}.tabs.connector`)}
						</TabsTrigger>
						<TabsTrigger value="other">
							<Plug aria-hidden />
							{t(`${key}.tabs.other`)}
						</TabsTrigger>
					</TabsList>
					<TabsContent value="claude-code" className="flex flex-col gap-2">
						<div className="relative flex flex-col gap-3 rounded-lg bg-foreground p-4 text-background">
							<pre className="overflow-x-auto font-mono text-sm sm:pr-36">{command(shown)}</pre>
							<CopyButton
								value={command(full)}
								label={t(`${key}.copyCommand`)}
								className="self-end border-background/30 bg-transparent text-background hover:bg-background/10 hover:text-background sm:absolute sm:top-2 sm:right-2"
							/>
						</div>
						<p className="text-xs text-muted-foreground">{t(`${key}.addressHint`)}</p>
					</TabsContent>
					<TabsContent value="connector">
						<ValueRows
							rows={[
								[t(`${key}.fields.name`), 'Faufil', 'Faufil'],
								[t(`${key}.fields.serverAddress`), address, address],
								[t(`${key}.fields.header`), 'Authorization', 'Authorization'],
								[t(`${key}.fields.value`), `Bearer ${shown}`, `Bearer ${full}`],
							]}
							hint={t(`${key}.connectorHint`)}
						/>
					</TabsContent>
					<TabsContent value="other">
						<ValueRows
							rows={[
								[t(`${key}.fields.transport`), 'HTTP (Streamable)', 'HTTP (Streamable)'],
								[t(`${key}.fields.address`), address, address],
								[
									t(`${key}.fields.header`),
									`Authorization: Bearer ${shown}`,
									`Authorization: Bearer ${full}`,
								],
								[t(`${key}.fields.or`), `x-api-key: ${shown}`, `x-api-key: ${full}`],
							]}
							hint={t(`${key}.otherHint`)}
						/>
					</TabsContent>
				</Tabs>

				{target && issuedKey ? (
					<WaitForFirstCall userId={target.userId} since={target.lastUsedAt} />
				) : null}

				<DialogFooter className="items-center sm:justify-between">
					{issuedKey ? (
						<label className="flex items-center gap-2 text-sm">
							<input
								type="checkbox"
								className="size-4 accent-primary"
								checked={copiedConfirmed}
								onChange={(event) => setCopiedConfirmed(event.target.checked)}
							/>
							{t(`${key}.copiedConfirm`)}
						</label>
					) : (
						<span />
					)}
					<Button disabled={issuedKey !== null && !copiedConfirmed} onClick={onClose}>
						{t(`${key}.done`)}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}

function ValueRows({
	rows,
	hint,
}: {
	rows: readonly (readonly [label: string, shown: string, copied: string])[]
	hint: string
}) {
	const { t } = useTranslation()
	return (
		<div className="flex flex-col gap-2">
			<dl className="divide-y border-y text-sm">
				{rows.map(([label, shown, copied]) => (
					<div key={label} className="flex items-center gap-3 py-1.5">
						<dt className="w-36 shrink-0 text-muted-foreground">{label}</dt>
						<dd className="min-w-0 flex-1 truncate font-mono">{shown}</dd>
						<CopyButton value={copied} label={t(`${key}.copyField`, { field: label })} iconOnly />
					</div>
				))}
			</dl>
			<p className="text-xs text-muted-foreground">{hint}</p>
		</div>
	)
}

// The list is read again every 5 s (not the fiche: each opening of it is audited) until
// the Agent's last use moves past the one known when the key was issued.
function WaitForFirstCall({ userId, since }: { userId: string; since: Date | string | null }) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const [connected, setConnected] = useState(false)
	const { data } = useQuery({
		...trpc.instanceAgent.list.queryOptions(),
		refetchInterval: connected ? false : WAIT_INTERVAL_MS,
	})
	const lastUsedAt = data?.find((agent) => agent.userId === userId)?.lastUsedAt ?? null

	useEffect(() => {
		if (lastUsedAt && (!since || new Date(lastUsedAt) > new Date(since))) setConnected(true)
	}, [lastUsedAt, since])

	return (
		<output className="flex items-center gap-2 rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
			{connected ? (
				<CircleCheck className="size-4 text-primary" aria-hidden />
			) : (
				<Activity className="size-4" aria-hidden />
			)}
			<span className={connected ? 'font-medium text-foreground' : undefined}>
				{t(connected ? `${key}.connected` : `${key}.waiting`)}
			</span>
		</output>
	)
}
