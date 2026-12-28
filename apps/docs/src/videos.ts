// Les vidéos de `static/videos/` : la page « En vidéo » les montre toutes, l'accueil en
// montre trois. Le titre, la description et la durée ne s'écrivent qu'ici.
// `tests/videos.test.ts` vérifie que chaque fichier y figure, et la durée de chacun.

export type VideoText = { title: string; alt: string }

/** L'app filmée : la Coordination sur ordinateur, l'App Terrain sur iPhone. */
export type VideoApp = 'coordination' | 'terrain'

export type DocVideo = {
	/** Chemin sous `static/videos/`, sans extension ; l'affiche `.jpg` a le même nom. */
	file: string
	/** La page de la fonction, ancre comprise. Sa rubrique vient du menu. */
	page: string
	/** Durée en secondes entières, arrondie à l'inférieur. */
	seconds: number
	/** Une version anglaise existe sous `static/videos/<app>/en/` : le site anglais la montre. */
	english?: true
	fr: VideoText
	en: VideoText
}

export const COORDINATION_VIDEOS: DocVideo[] = [
	{
		file: 'app-coordination/sos',
		page: '/securite/sos#côté-coordination',
		seconds: 19,
		fr: {
			title: 'Traiter un SOS',
			alt: 'Un SOS arrive à la coordination, il est pris en charge puis levé',
		},
		en: {
			title: 'Handle an SOS',
			alt: 'An SOS reaches coordination, someone takes charge, then it is lifted',
		},
	},
	{
		file: 'app-coordination/sortie-en-solo',
		page: '/securite/partir-en-solo#côté-coordination',
		seconds: 12,
		fr: {
			title: 'Suivre une Sortie en solo',
			alt: 'Une Sortie en solo est lancée pour un Moyen depuis son menu',
		},
		en: {
			title: 'Follow a solo outing',
			alt: 'A solo outing is started for an Asset from its menu',
		},
	},
	{
		file: 'app-coordination/check-in-manque',
		page: '/securite/alertes#côté-coordination',
		seconds: 14,
		fr: {
			title: 'Traiter un Check-in manqué',
			alt: 'Un Check-in manqué lève une Alerte, elle est prise en charge, puis la personne répond',
		},
		en: {
			title: 'Handle a missed check-in',
			alt: 'A missed check-in raises an Alert, someone takes charge, then the person answers',
		},
	},
	{
		file: 'app-coordination/nouveau-point',
		page: '/carte/poi#côté-coordination',
		seconds: 13,
		fr: {
			title: 'Placer un point',
			alt: 'Un clic droit sur la carte crée un point « Observation », qui est nommé',
		},
		en: {
			title: 'Place a point',
			alt: 'A right-click on the map creates an "Observation" point, which is then named',
		},
	},
	{
		file: 'app-coordination/dessiner-une-zone',
		page: '/carte/zones#côté-coordination',
		seconds: 19,
		fr: {
			title: 'Dessiner une Zone',
			alt: 'Une Zone « Feu interdit » est dessinée point par point, puis nommée',
		},
		en: {
			title: 'Draw a Zone',
			alt: 'A Zone is drawn point by point on the map, then named',
		},
	},
	{
		file: 'app-coordination/calques',
		page: '/carte/calques#côté-coordination',
		seconds: 14,
		fr: {
			title: 'Afficher des calques',
			alt: "Des calques sont affichés et masqués, puis les réglages de l'un d'eux sont ouverts",
		},
		en: {
			title: 'Show layers',
			alt: 'Layers are shown and hidden, then the settings of one of them are opened',
		},
	},
	{
		file: 'app-coordination/dessiner-un-objet',
		english: true,
		page: '/carte/calques#dessiner-un-objet',
		seconds: 14,
		fr: {
			title: 'Dessiner dans un calque',
			alt: 'Une ligne est dessinée point par point dans un calque, puis nommée',
		},
		en: {
			title: 'Draw in a layer',
			alt: 'A line is drawn point by point in a layer, then named',
		},
	},
	{
		file: 'app-coordination/importer-un-fichier',
		english: true,
		page: '/carte/calques#importer-un-fichier-ou-une-adresse',
		seconds: 12,
		fr: {
			title: 'Importer un fichier',
			alt: 'Un fichier est choisi, vérifié, puis ajouté à la carte comme calque',
		},
		en: {
			title: 'Import a file',
			alt: 'A file is chosen, checked, then added to the map as a layer',
		},
	},
	{
		file: 'app-coordination/caler-une-image',
		english: true,
		page: '/carte/calques#caler-une-image',
		seconds: 15,
		fr: {
			title: 'Caler une image',
			alt: 'Une photo aérienne de l’IGN est posée sur la carte, agrandie, puis enregistrée',
		},
		en: {
			title: 'Position an image',
			alt: 'An aerial photo from IGN is placed on the map, enlarged, then saved',
		},
	},
	{
		file: 'app-coordination/suivi-en-direct',
		page: '/app-coordination/pilotage-temps-reel#la-carte',
		seconds: 17,
		fr: {
			title: 'Suivre les Moyens en direct',
			alt: "Trois Moyens avancent sur la carte, l'un est centré, puis il arrive à son point",
		},
		en: {
			title: 'Follow Assets live',
			alt: 'Three Assets move on the map, one is centered, then it reaches its point',
		},
	},
	{
		file: 'app-coordination/fonds-de-carte',
		page: '/app-coordination/pilotage-temps-reel#la-carte',
		seconds: 15,
		fr: {
			title: 'Changer de fond de carte',
			alt: "Les réglages de carte passent d'un fond à l'autre, jusqu'au Plan IGN",
		},
		en: {
			title: 'Change the base map',
			alt: 'The map settings switch from one base map to the next, up to IGN Plan',
		},
	},
	{
		file: 'app-coordination/affecter-une-personne',
		english: true,
		page: '/equipe/moyens-et-equipes#affecter-les-personnes',
		seconds: 14,
		fr: {
			title: 'Affecter une personne',
			alt: 'En mode Modifier, une personne est cherchée par son nom puis affectée à un Moyen',
		},
		en: {
			title: 'Assign a person',
			alt: 'In edit mode, a person is searched by name, then assigned to an Asset',
		},
	},
	{
		file: 'app-coordination/envoyer-un-moyen',
		page: '/pilotage/envoyer-un-moyen#côté-coordination',
		seconds: 14,
		fr: {
			title: 'Envoyer un Moyen',
			alt: "Un Moyen reçoit une destination depuis l'App Coordination",
		},
		en: {
			title: 'Send an Asset',
			alt: 'An Asset receives a destination from Faufil Coordination',
		},
	},
	{
		file: 'app-coordination/routage',
		page: '/pilotage/routage#côté-coordination',
		seconds: 18,
		fr: {
			title: 'Répartir les points',
			alt: 'Les points sont répartis entre les Moyens disponibles, puis la proposition est appliquée',
		},
		en: {
			title: 'Share out the points',
			alt: 'The points are shared out between the available Assets, then the proposal is applied',
		},
	},
	{
		file: 'app-coordination/messages',
		page: '/app-terrain/notifications#côté-coordination',
		seconds: 16,
		fr: {
			title: 'Écrire à un Moyen',
			alt: "Un message écrit à un Moyen depuis l'App Coordination",
		},
		en: {
			title: 'Write to an Asset',
			alt: 'A message written to an Asset from Faufil Coordination',
		},
	},
	{
		file: 'app-coordination/journal',
		page: '/apres/journal-et-export#côté-coordination',
		seconds: 20,
		fr: {
			title: 'Écrire et chercher dans le Journal',
			alt: "Une entrée est écrite dans le Journal, une recherche est faite, puis l'export est ouvert",
		},
		en: {
			title: 'Write and search in the Journal',
			alt: 'An entry is written in the Journal, a search is run, then the export is opened',
		},
	},
]

export const FIELD_VIDEOS: DocVideo[] = [
	{
		file: 'app-terrain/rejoindre-par-qr-code',
		english: true,
		page: '/equipe/inviter#rejoindre-avec-un-qr-code',
		seconds: 12,
		fr: {
			title: 'Rejoindre une opération',
			alt: 'Après le scan du QR code, la personne accepte de rejoindre l’opération et arrive sur la carte',
		},
		en: {
			title: 'Join an operation',
			alt: 'After scanning the QR code, the person agrees to join the operation and lands on the map',
		},
	},
	{
		file: 'app-terrain/sos',
		page: '/securite/sos#côté-terrain',
		seconds: 18,
		fr: {
			title: 'Envoyer un SOS',
			alt: 'Appui de 3 secondes sur SOS, écran de confirmation, puis levée du SOS',
		},
		en: {
			title: 'Send an SOS',
			alt: 'SOS held for 3 seconds, confirmation screen, then the SOS is lifted',
		},
	},
	{
		file: 'app-terrain/partir-en-solo',
		page: '/securite/partir-en-solo#partir',
		seconds: 15,
		fr: {
			title: 'Partir en solo',
			alt: "Réglage d'une Sortie en solo de 4 heures, puis départ",
		},
		en: {
			title: 'Start a solo outing',
			alt: 'Setting up a 4-hour solo outing, then leaving',
		},
	},
	{
		file: 'app-terrain/check-in',
		page: '/securite/partir-en-solo#répondre-au-check-in',
		seconds: 15,
		fr: {
			title: 'Répondre à un Check-in',
			alt: 'La demande « Tout va bien ? » arrive, la personne répond',
		},
		en: {
			title: 'Answer a check-in',
			alt: 'The check-in request arrives and the person answers',
		},
	},
	{
		file: 'app-terrain/sans-reseau',
		page: '/securite/partir-en-solo#annoncer-une-zone-sans-réseau',
		seconds: 14,
		fr: {
			title: 'Annoncer une zone sans réseau',
			alt: 'Une absence de réseau de 2 heures est annoncée',
		},
		en: {
			title: 'Announce an area with no network',
			alt: 'A 2-hour stretch without network is announced',
		},
	},
	{
		file: 'app-terrain/equipe-et-statut',
		page: '/equipe/statuts-et-pause#changer-de-statut',
		seconds: 24,
		fr: {
			title: 'Changer de statut',
			alt: 'Liste des Moyens, passage en pause, puis reprise',
		},
		en: {
			title: 'Change status',
			alt: 'List of Assets, pause, then resume',
		},
	},
	{
		file: 'app-terrain/signaler-fumee',
		page: '/carte/poi#poser-un-poi',
		seconds: 20,
		fr: {
			title: 'Signaler une fumée',
			alt: 'Un point « Fumée » est placé sur la carte et nommé',
		},
		en: {
			title: 'Report smoke',
			alt: 'A smoke point is placed on the map and named',
		},
	},
	{
		file: 'app-terrain/carte-et-fonds',
		page: '/app-terrain/utilisation#carte',
		seconds: 27,
		fr: {
			title: 'Changer de fond de carte',
			alt: "Déplacement sur la carte, fiche d'un point, passage en photo satellite",
		},
		en: {
			title: 'Change the base map',
			alt: 'Moving around the map, opening a point, switching to satellite imagery',
		},
	},
	{
		file: 'app-terrain/carte-hors-ligne',
		page: '/carte/hors-ligne#côté-terrain',
		seconds: 23,
		fr: {
			title: 'Télécharger la carte',
			alt: 'Téléchargement de la carte de la zone pour un usage sans réseau',
		},
		en: {
			title: 'Download the map',
			alt: 'Downloading the map of the area for offline use',
		},
	},
	{
		file: 'app-terrain/destination-et-navigation',
		page: '/pilotage/envoyer-un-moyen#côté-terrain',
		seconds: 29,
		fr: {
			title: 'Rejoindre une destination',
			alt: "Une destination arrive, la navigation est lancée jusqu'à l'arrivée",
		},
		en: {
			title: 'Go to a destination',
			alt: 'A destination arrives and navigation runs until arrival',
		},
	},
	{
		file: 'app-terrain/messages',
		page: '/app-terrain/notifications#côté-terrain',
		seconds: 23,
		fr: {
			title: 'Lire et répondre',
			alt: 'Un message de la coordination est ouvert depuis le bandeau affiché dans l’app, puis reçoit une réponse',
		},
		en: {
			title: 'Read and reply',
			alt: 'A message from coordination is opened from the banner shown in the app, then answered',
		},
	},
]

export const VIDEOS: Record<VideoApp, DocVideo[]> = {
	coordination: COORDINATION_VIDEOS,
	terrain: FIELD_VIDEOS,
}

export const ALL_VIDEOS: DocVideo[] = [...COORDINATION_VIDEOS, ...FIELD_VIDEOS]

/** L'app d'une vidéo, d'après son dossier dans `static/videos/`. */
export function videoApp(video: DocVideo): VideoApp {
	return video.file.startsWith('app-terrain/') ? 'terrain' : 'coordination'
}

/** Une vidéo par son chemin. Lève une erreur si elle n'est pas dans la liste. */
export function videoByFile(file: string): DocVideo {
	const video = ALL_VIDEOS.find((v) => v.file === file)
	if (!video) throw new Error(`vidéo absente de src/videos.ts : ${file}`)
	return video
}
