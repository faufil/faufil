// Every column of the schema that points at `users`, and what the « Mes données » zip
// does with it: the file it lands in, or why it stays out. `coverage.test.ts` fails on a
// column missing here, so a table holding someone's identifier cannot slip past unnoticed.

export type Coverage = { file: string } | { excluded: string }

const AUTHORED = 'objet partagé de l’Opération qu’elle a créé ou modifié, pas une donnée sur elle'
const ACTED_ON_OTHER = 'geste fait sur la donnée d’une autre personne, qui la nommerait'
const INVITED_OTHER = 'invitation envoyée à l’e-mail d’une autre personne'

export const MY_DATA_COVERAGE: Record<string, Coverage> = {
	'sessions.user_id': { file: 'appareils-et-sessions.json' },
	'device_registration.user_id': { file: 'appareils-et-sessions.json' },
	'trackers.user_id': { file: 'appareils-et-sessions.json' },
	'linked_beacons.user_id': { file: 'appareils-et-sessions.json' },
	'auth_members.user_id': { file: 'appartenances.json' },
	'operation_members.user_id': { file: 'appartenances.json' },
	'operation_alert_responders.user_id': { file: 'appartenances.json' },
	'instance_managers.user_id': { file: 'appartenances.json' },
	'user_flags.user_id': { file: 'profil.json' },
	'user_phone_numbers.user_id': { file: 'profil.json' },
	'assignments.user_id': { file: 'affectations.csv' },
	'positions.user_id': { file: 'positions.csv' },
	'phone_measures.user_id': { file: 'mesures-du-telephone.csv' },
	'messages.author_id': { file: 'messages.csv' },
	'message_attachments.uploader_id': { file: 'messages.csv' },
	'log_entries.author_id': { file: 'journal.csv' },
	'alerts.user_id': { file: 'alertes-et-sorties.csv' },
	'solo_outings.user_id': { file: 'alertes-et-sorties.csv' },

	'accounts.user_id': { excluded: 'mot de passe et jetons de connexion, des secrets' },
	'two_factors.user_id': {
		excluded: 'secret de double authentification ; profil.json dit si elle est activée',
	},
	'session_tombstones.user_id': { excluded: 'jetons de session révoqués, des secrets' },
	'oauth_access_tokens.user_id': { excluded: 'jetons d’une Application, des secrets' },
	'oauth_refresh_tokens.user_id': { excluded: 'jetons d’une Application, des secrets' },
	'oauth_consents.user_id': { excluded: 'Applications autorisées, listées dans le profil' },
	'oauth_clients.user_id': {
		excluded: 'Application déclarée sur l’instance, jamais par une personne',
	},
	'message_reads.user_id': {
		excluded: 'accusé de lecture d’un message écrit par une autre personne',
	},
	'agents.user_id': { excluded: 'compte de service d’un Agent, jamais une personne' },
	'training_characters.user_id': {
		excluded: 'Personnage d’une Opération d’entraînement, jamais une personne',
	},
	'operation_public_links.service_user_id': {
		excluded: 'compte de service d’un lien public, jamais une personne',
	},
	'auth_invitations.inviter_id': { excluded: INVITED_OTHER },
	'organization_invitations.invited_by': { excluded: INVITED_OTHER },
	'operation_invitations.invited_by': { excluded: INVITED_OTHER },
	'organization_provisioning_invites.created_by': { excluded: INVITED_OTHER },
	'instance_managers.granted_by_user_id': { excluded: ACTED_ON_OTHER },
	'alerts.acknowledged_by': { excluded: ACTED_ON_OTHER },
	'alerts.closed_by': { excluded: ACTED_ON_OTHER },
	'solo_outings.started_by': {
		excluded: 'la Sortie en solo est exportée pour la personne qui sort',
	},
	'solo_outings.ended_by': { excluded: 'la Sortie en solo est exportée pour la personne qui sort' },
	'operation_alert_responders.added_by': { excluded: ACTED_ON_OTHER },
	'sms_relayed_records.via_user_id': { excluded: ACTED_ON_OTHER }, // a record of another person
	'sms_relayed_records.author_user_id': { excluded: 'Origine de données exportées ailleurs' },
	'meshcore_replies.recipient_user_id': { excluded: 'copie d’un message ou d’une Alerte exportés' },
	'agents.created_by_user_id': { excluded: AUTHORED },
	'training_operations.created_by_user_id': {
		excluded: 'Opération déjà dans appartenances.json ; dit seulement quelle Application l’a créée',
	},
	'operation_join_links.created_by': { excluded: AUTHORED },
	'operation_public_links.created_by': { excluded: AUTHORED },
	'import_batches.created_by_user_id': { excluded: AUTHORED },
	'layers.created_by_user_id': { excluded: AUTHORED },
	'layer_features.created_by_user_id': { excluded: AUTHORED },
	'points_of_interest.created_by_user_id': { excluded: AUTHORED },
	'tour_stops.created_by_user_id': { excluded: AUTHORED },
	'zone_status_changes.changed_by_user_id': { excluded: AUTHORED },
}
