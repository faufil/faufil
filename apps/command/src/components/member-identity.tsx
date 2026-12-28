import type { OrganizationRole } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import { AgentAvatar } from '@/components/agent-avatar'
import { AgentBadge } from '@/components/agent-badge'
import { PersonAvatar } from '@/components/person-avatar'
import { Badge } from '@/components/ui/badge'

// The Name cell of Personnes (Organization) and Participants (Operation). An Agent
// shows `agentDetail` where a person shows their address: its technical address
// (`agent-<id>@agent.navis.invalid`) means nothing to anyone.
export function MemberIdentity({
	member,
	selfLabel,
	agentDetail,
}: {
	member: { userName: string; userEmail: string; userImage: string | null; isAgent: boolean }
	// « Vous » on one's own line, nothing elsewhere.
	selfLabel: string | null
	agentDetail: string
}) {
	return (
		<div className="flex items-center gap-3">
			{member.isAgent ? (
				<AgentAvatar />
			) : (
				<PersonAvatar name={member.userName || member.userEmail} image={member.userImage} />
			)}
			<div className="flex min-w-0 flex-col">
				<span className="flex items-center gap-2 font-medium">
					{member.userName}
					{selfLabel && <Badge variant="secondary">{selfLabel}</Badge>}
					{member.isAgent && <AgentBadge />}
				</span>
				<span className="truncate text-xs text-muted-foreground">
					{member.isAgent ? agentDetail : member.userEmail}
				</span>
			</div>
		</div>
	)
}

// « Organisation : Éditeur », what Participants and « Ajouter des personnes » show under an Agent.
export function useAgentRoleLabel(): (role: OrganizationRole | null) => string {
	const { t } = useTranslation()
	return (role) =>
		role
			? t('operationMembers.agentOrganizationRole', { role: t(`organizationMembers.role.${role}`) })
			: ''
}
