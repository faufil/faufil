// La scène : une journée de veille en massif forestier, tenue par une association fictive.
// Aucun nom de personne, d'association ou d'événement réel. Le fond de carte et les lieux-dits sont réels (Diois).
// Les durées « il y a » sont en minutes avant l'heure du semis.

export const OPERATION = 'Veille du massif, Glandasse'
export const PASSWORD = 'veille-du-massif'
export const DOMAIN = 'example.org'

export const ORGS = { APMD: { name: 'Association de Prévention des Massifs du Diois', tag: 'APMD', admin: 'claire' } }
export const DESK = ['claire', 'bastien']
export const RESPONDERS = ['bastien', 'olivier']
export const PERIMETER = { west: 5.33, south: 44.68, east: 5.5, north: 44.79 }
export const ACTIVE = 280
export const CREATED_DAYS = 5

export const PEOPLE = {
	claire: ['Claire Vernet', 'APMD', 'ADMIN'], bastien: ['Bastien Oller', 'APMD', 'EDITOR'],
	nina: ['Nina Sabatier', 'APMD'], gael: ['Gaël Morin', 'APMD'], mila: ['Mila Jourdan', 'APMD'],
	etienne: ['Étienne Faure', 'APMD'], rose: ['Rose Amblard', 'APMD'],
	olivier: ['Olivier Tessier', 'APMD'], fanny: ['Fanny Lacour', 'APMD'],
	adele: ['Adèle Rostan', 'APMD'], samir: ['Samir Khelifi', 'APMD'],
	marion: ['Marion Peyre', 'APMD'], joel: ['Joël Grange', 'APMD'],
	louis: ['Louis Arnaud', 'APMD'], ivan: ['Ivan Costa', 'APMD'],
}

export const LAYERS = [
	{ name: 'Circuits de veille', color: '#7c3aed', strokeWidth: 4, features: [
		{ name: 'Valcroissant', profile: 'pedestrian', points: [[5.4025, 44.7375], [5.4320, 44.7461], [5.4480, 44.7480]] },
		{ name: 'Croix de Justin', profile: 'pedestrian', points: [[5.3745, 44.7525], [5.3590, 44.7370], [5.3503, 44.7441]] },
		{ name: 'Col des Caux', profile: 'pedestrian', points: [[5.4300, 44.7130], [5.4450, 44.7185], [5.4601, 44.7214]] },
	] },
	{ name: 'Tour en 4x4', color: '#0891b2', strokeWidth: 4, defaultVisible: false, features: [
		{ name: 'Die, Romeyer, Laval', profile: 'car', points: [[5.3745, 44.7525], [5.4110, 44.7760], [5.4300, 44.7130]] },
	] },
	// Volumes inventés : la taille des disques et la couleur suivent l'attribut.
	{ name: 'Réserves d’eau', color: '#1d4ed8', defaultVisible: false, styleRules: {
		label: { mode: 'attribute', attribute: 'Volume (m³)' },
		size: { mode: 'attribute', attribute: 'Volume (m³)', minRadius: 7, maxRadius: 26, max: 120 },
		color: { mode: 'steps', attribute: 'Volume (m³)', ramp: 'blue', breaks: [10, 30, 60, 90, 120], count: 4 },
	}, features: [['Die nord', 120, 5.3680, 44.7640], ['Romeyer', 60, 5.4110, 44.7760], ['Sallières', 30, 5.4025, 44.7375], ['Laval', 90, 5.4300, 44.7130], ['Molières', 45, 5.3930, 44.7270], ['Justin', 15, 5.3590, 44.7370], ['Aix', 110, 5.4050, 44.7060], ['Valcroissant', 20, 5.4320, 44.7461], ['Col des Caux', 10, 5.4601, 44.7214]]
		.map(([name, volume, lon, lat]) => ({ name, at: [lon, lat], properties: { 'Volume (m³)': String(volume) } })) },
]

export const ASSET_TYPES = {
	pied: ['Patrouille à pied', 'pedestrian', 'Footprints'], guet: ['Guet', 'pedestrian', 'Binoculars'],
	toutterrain: ['4x4', 'vehicle', 'CarFront'], vtt: ['VTT', 'pedestrian', 'Bike'], drone: ['Drone', 'aerial', 'Plane'],
}
// Les trois premiers types forment le rail de création de l'App Terrain.
export const POI_TYPES = {
	fumee: ['Fumée', 'Flame', '#dc2626', true], danger: ['Danger', 'AlertTriangle', '#d97706', true],
	observation: ['Observation', 'Eye', '#7c3aed'], eau: ['Point d’eau', 'Droplets', '#0369a1'],
	guet: ['Poste de guet', 'Binoculars', '#15803d'], abri: ['Abri', 'Home', '#475569'], depart: ['Départ de sentier', 'Signpost', '#0e7490'],
}
export const ZONE_TYPES = {
	secteur: ['Secteur', '#15803d', 'dashed', 2, '#15803d1a', 'information'],
	reseau: ['Sans réseau', '#475569', 'dashed', 2, '#47556933', 'information'],
	feu: ['Feu interdit', '#dc2626', 'solid', 2, '#dc26261f', 'information'],
}

export const POIS = {
	local: ['Local de l’association', 'abri', 5.3745, 44.7525],
	valcroissant: ['Abri de Valcroissant', 'abri', 5.4320, 44.7461],
	guetJustin: ['Croix de Justin', 'guet', 5.3503, 44.7441],
	guetBret: ['Pas de Bret', 'guet', 5.4069, 44.7528],
	guetCaux: ['Col des Caux', 'guet', 5.4601, 44.7214],
	eauSallieres: ['Citerne de Sallières', 'eau', 5.4025, 44.7375],
	eauRomeyer: ['Citerne de Romeyer', 'eau', 5.4110, 44.7760],
	eauLaval: ['Citerne de Laval', 'eau', 5.4300, 44.7130],
	departJustin: ['Départ, piste de Justin', 'depart', 5.3590, 44.7370],
	arbre: ['Arbre en travers du sentier', 'danger', 5.4215, 44.7425],
	pierres: ['Chute de pierres', 'danger', 5.4480, 44.7480],
	foyer: ['Foyer éteint, à surveiller', 'observation', 5.4260, 44.7690],
	fumee: ['Fumée aperçue, bois de Laval', 'fumee', 5.4450, 44.7185],
}
export const POI_AGO = { foyer: 150, pierres: 118, arbre: 64, fumee: 22 }

export const ZONES = [
	['Vallon sans réseau', 'reseau', [[5.4380, 44.7640], [5.4530, 44.7650], [5.4560, 44.7560], [5.4430, 44.7530], [5.4360, 44.7580]]],
	['Bois de Laval', 'feu', [[5.4330, 44.7250], [5.4460, 44.7270], [5.4560, 44.7210], [5.4540, 44.7130], [5.4400, 44.7110]]],
	['Secteur Justin', 'secteur', [[5.3460, 44.7480], [5.3660, 44.7470], [5.3790, 44.7340], [5.3770, 44.7190], [5.3470, 44.7190]]],
]

export const TEAMS = [['Guets', 'APMD'], ['Patrouilles', 'APMD'], ['Véhicules', 'APMD']]

export const ASSETS = {
	justin: { name: 'Guet Justin', type: 'guet', team: 'Guets', crew: ['etienne'], battery: 72,
		path: [[270, 5.3745, 44.7525], [190, 5.3503, 44.7441]] },
	bret: { name: 'Guet Pas de Bret', type: 'guet', team: 'Guets', crew: ['rose'], battery: 64,
		path: [[270, 5.3745, 44.7525], [200, 5.4069, 44.7528]] },
	valcroissant: { name: 'Patrouille Valcroissant', type: 'pied', team: 'Patrouilles', crew: ['nina'], battery: 81, speed: 1.1,
		path: [[262, 5.4025, 44.7375], [205, 5.4320, 44.7461], [170, 5.4320, 44.7461], [120, 5.4480, 44.7480], [90, 5.4480, 44.7480], [0, 5.4350, 44.7390]] },
	romeyer: { name: 'Patrouille Romeyer', type: 'pied', team: 'Patrouilles', crew: ['gael'], battery: 58, speed: 1.2,
		path: [[255, 5.4110, 44.7760], [160, 5.4260, 44.7690], [130, 5.4260, 44.7690], [0, 5.4230, 44.7610]] },
	caux: { name: 'Patrouille col des Caux', type: 'pied', team: 'Patrouilles', crew: ['mila'], battery: 43, speed: 1,
		path: [[240, 5.4300, 44.7130], [120, 5.4601, 44.7214], [60, 5.4601, 44.7214], [0, 5.4640, 44.7290]] },
	laval: { name: 'Binôme Laval', type: 'pied', team: 'Patrouilles', crew: ['marion', 'joel'], battery: 77,
		path: [[250, 5.4025, 44.7375], [150, 5.4300, 44.7130], [20, 5.4300, 44.7130]] },
	die: { name: '4x4 Die', type: 'toutterrain', team: 'Véhicules', crew: ['olivier', 'fanny'], battery: 90,
		path: [[265, 5.3745, 44.7525], [235, 5.4110, 44.7760], [190, 5.4110, 44.7760], [165, 5.3745, 44.7525], [18, 5.3745, 44.7525]] },
	chatillon: { name: '4x4 Laval', type: 'toutterrain', team: 'Véhicules', crew: ['adele', 'samir'], battery: 86,
		path: [[260, 5.3745, 44.7525], [235, 5.3998, 44.7128], [16, 5.3998, 44.7128]] },
	vtt: { name: 'VTT de liaison', type: 'vtt', team: 'Véhicules', crew: ['louis'], battery: 69,
		path: [[245, 5.3745, 44.7525], [200, 5.3590, 44.7370], [140, 5.3590, 44.7370], [95, 5.4025, 44.7375], [58, 5.4025, 44.7375]] },
	drone: { name: 'Drone de veille', type: 'drone', team: 'Véhicules', crew: ['ivan'], battery: 52, straight: true, speed: 8,
		path: [[210, 5.3998, 44.7128], [195, 5.4300, 44.7300], [180, 5.3998, 44.7128], [14, 5.3998, 44.7128], [0, 5.4380, 44.7225]] },
}

export const DISPATCHES = [
	{ ago: 20, asset: 'laval', poi: 'fumee', part: 0.55, speed: 1.4 },
	{ ago: 16, asset: 'chatillon', poi: 'fumee', part: 0.45, speed: 8 },
	{ ago: 18, asset: 'die', poi: 'eauSallieres', part: 0.5, speed: 11 },
]
export const TOURS = { die: ['eauLaval', 'eauRomeyer', 'local'] }
export const ARRIVED = [{ ago: 58, asset: 'vtt', poi: 'arbre', after: 24 }]

// Cinq personnes sont seules sur le terrain, chacune avec sa Sortie en solo.
export const SOLO = {
	justin: { since: 190, planned: 300, every: 60, next: 34 },
	bret: { since: 200, planned: 300, every: 60, next: 21 },
	valcroissant: { since: 170, planned: 240, every: 30, next: 17 },
	romeyer: { since: 155, planned: 240, every: 30, next: 9 },
	caux: { since: 120, planned: 240, every: 30, next: 4 },
}

export const MESSAGES = [
	[268, 'claire', 'all', 'Bonjour à toutes et tous. Vent du nord et sol sec aujourd’hui : on garde un œil sur les fumées. Bonne veille !'],
	[262, 'bastien', 'team:Patrouilles', 'Sans binôme sur un sentier, lancez votre Sortie en solo avant de partir.'],
	[198, 'rose', 'asset:bret', 'En place au Pas de Bret, vue dégagée jusqu’à Romeyer.'],
	[188, 'etienne', 'asset:justin', 'En place à la Croix de Justin. Rien à signaler.'],
	[150, 'gael', 'asset:romeyer', 'Foyer éteint au bord du sentier, cendres froides. J’ai mis un point.'],
	[147, 'bastien', 'asset:romeyer', 'Merci Gaël, on repassera demain.'],
	[118, 'nina', 'asset:valcroissant', 'Pierres sur le sentier sous les falaises. Ça passe, mais prudence.'],
	[116, 'claire', 'asset:valcroissant', 'Bien reçu. Tu redescends par le même chemin ?'],
	[114, 'nina', 'asset:valcroissant', 'Non, par le sud. Pas de réseau dans le vallon, je te réécris de l’autre côté.'],
	[62, 'claire', 'asset:vtt', 'Arbre en travers au-dessus de Sallières. Tu peux aller voir ?'],
	[33, 'louis', 'asset:vtt', 'Sur place. Trop gros pour la scie, il faudra la tronçonneuse.'],
	[31, 'nina', 'asset:valcroissant', 'Je suis de retour côté réseau. Tout va bien.'],
	[22, 'rose', 'asset:bret', 'Fumée blanche au-dessus du bois de Laval, une seule colonne.', true],
	[19, 'bastien', 'asset:laval', 'Fumée signalée au bois de Laval. Vous êtes les plus proches, allez voir sans vous exposer.', true],
	[17, 'marion', 'asset:laval', 'On y va, 20 minutes à pied.'],
	[15, 'bastien', 'asset:chatillon', 'Le binôme monte à pied. Rejoignez-le par la piste avec la réserve d’eau.'],
	[9, 'joel', 'asset:laval', 'On sent la fumée, pas de flammes visibles d’ici.'],
	[7, 'claire', 'asset:laval', 'Merci. Restez dos au vent et gardez la piste en vue.'],
	[4, 'etienne', 'asset:justin', 'Vu d’ici, la colonne ne grossit pas.'],
	[2, 'marion', 'asset:laval', 'Bien reçu.'],
]
export const LOG = [
	[272, 'claire', 'Début de la veille, 15 personnes engagées, 5 seules sur leur poste.'],
	[266, 'claire', 'Vent du nord 30 km/h, sol sec.', '3'],
	[96, 'bastien', 'Relève des guets prévue à 17 h.'],
	[21, 'bastien', 'Fumée au bois de Laval, vérification en cours.', '4'],
]

export const STYLE = 'ign-plan'
export const VIEWS = { large: 'lat=44.7375&lon=5.4105&zoom=12.1', pres: 'lat=44.7180&lon=5.4400&zoom=14.1', messages: 'lat=44.7165&lon=5.4380&zoom=13.4' }
export const THREAD = 'Binôme Laval'
export const ALERT = { kind: 'check_in_missed', asset: 'caux' }
