// Durée d'une Opération d'essai, posée par le serveur, annoncée à l'ouverture.
// Limite de participants, que le serveur lève et que l'App Coordination reconnaît.
export const TRIAL_OPERATION_DURATION_MS = 24 * 60 * 60 * 1000
export const TRIAL_MAX_PARTICIPANTS = 25
export const TRIAL_PARTICIPANT_LIMIT_MESSAGE = "limite de 25 participants de l'essai atteinte"

// Une Opération à la fois : `operation.create` refuse tant qu'une autre
// n'est pas clôturée. L'App Coordination l'explique au lieu de « Vous n'avez pas les droits ».
export const TRIAL_ONE_OPERATION_AT_A_TIME_MESSAGE =
	"pendant l'essai, une Opération à la fois : clôturez ou supprimez la précédente"

// « Storage usage and trial limit » — space an Organisation `TRIAL` may use for
// files and layers, counted in the same 1024-based megabytes the apps display.
export const TRIAL_MAX_STORAGE_BYTES = 50 * 1024 * 1024
// The gauge warns from this share of the limit.
export const STORAGE_WARNING_RATIO = 0.8

// e-mails d'invitation d'une Organisation `TRIAL` en 24 heures, invitations d'Opération et
// d'Organisation ensemble, renvois compris ; et vers une même adresse depuis la même Organisation.
export const TRIAL_INVITATION_EMAIL_WINDOW_MS = 24 * 60 * 60 * 1000
export const TRIAL_MAX_INVITATION_EMAILS_PER_ORGANIZATION = 50
export const TRIAL_MAX_INVITATION_EMAILS_PER_ADDRESS = 3
export const TRIAL_INVITATION_LIMIT_MESSAGE = "limite d'e-mails d'invitation de l'essai atteinte"
