import type { ZipPiece } from '../operation-export/zip-stream'
import { messagesCsv } from './messages-csv'
import { phoneMeasuresCsv } from './phone-measures'
import { devicesJson, membershipsJson, profileJson } from './profile'
import { alertsAndOutingsCsv, assignmentsCsv, logEntriesCsv, positionsCsv } from './tables'

// The files of a person's « Mes données » zip (right of access, RGPD art. 15), in
// order, as pieces for `zipStream`. Times are UTC ISO 8601.

export async function* myDataPieces(userId: string, exportedAt: Date): AsyncGenerator<ZipPiece> {
	const profile = await profileJson(userId)
	if (profile === null) throw new Error('user vanished')
	yield { file: 'LISEZMOI.txt', data: readme(exportedAt) }
	yield { file: 'profil.json', data: profile }
	yield { file: 'appartenances.json', data: await membershipsJson(userId) }
	yield { file: 'appareils-et-sessions.json', data: await devicesJson(userId) }
	yield* assignmentsCsv(userId)
	yield* positionsCsv(userId)
	yield* messagesCsv(userId)
	yield* logEntriesCsv(userId)
	yield* alertsAndOutingsCsv(userId)
	yield* phoneMeasuresCsv(userId)
}

function readme(exportedAt: Date): string {
	return [
		'Mes données Faufil',
		`Date de l'export : ${exportedAt.toISOString()}`,
		'',
		"Ce fichier répond à votre droit d'accès (RGPD, article 15). Il contient les données qui portent votre identifiant.",
		'',
		'profil.json : nom, e-mail, dates du compte, double authentification activée ou non, numéro de téléphone et son partage.',
		'appartenances.json : Organisations et Opérations, avec votre rôle et les dates.',
		'appareils-et-sessions.json : sessions (adresse IP, navigateur ou app, dates), appareils inscrits aux notifications, balises, balises radio reliées au téléphone.',
		'affectations.csv : Opération, Moyen, début et fin de chaque Affectation.',
		'positions.csv : vos relevés de position.',
		'messages.csv : les messages que vous avez écrits, et le nom de leurs fichiers joints.',
		"journal.csv : les entrées du Journal dont vous êtes l'auteur. Pour une entrée automatique, seul son code est donné : sa description peut nommer une autre personne.",
		'alertes-et-sorties.csv : vos SOS, vos alertes et vos Sorties en solo.',
		"mesures-du-telephone.csv : l'état de votre téléphone pendant le suivi (réseau, batterie, app ouverte ou non), gardé 30 jours, sans position.",
		'',
		'Heures : UTC, ISO 8601. Coordonnées : WGS 84, degrés décimaux. Précision : mètres. Cap : degrés. Vitesse : m/s. Batterie : %.',
		'Un Moyen temporaire est écrit « Moyen temporaire » : son nom peut être celui d’une personne.',
		'',
		"Ce qui n'y est pas :",
		"- les secrets : mot de passe, jetons de session, secret de double authentification, clés d'API, adresses de notification ;",
		'- les autres personnes : qui a pris en charge une alerte, à qui vous avez envoyé une invitation, qui a lu vos messages ;',
		'- le contenu des fichiers joints, seulement leur nom ;',
		'- les données déjà anonymisées, qui ne sont plus rattachées à vous ;',
		"- la langue de l'interface, gardée sur l'appareil et jamais sur le serveur ;",
		'- les objets créés pour une Opération (POI, Zones, calques) : ils appartiennent à l’Opération.',
		'',
	].join('\r\n')
}
