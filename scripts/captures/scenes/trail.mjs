// La scène : une course de trail fictive, « Trail des Deux Rives ». Aucun nom de personne,
// d'organisation ou d'événement réel. Le fond de carte est réel (un lac de Savoie).
// Les durées « il y a » sont en minutes avant l'heure du semis.

export const OPERATION = 'Trail des Deux Rives'
export const PASSWORD = 'trail-des-deux-rives'
export const DOMAIN = 'example.org'

export const ORGS = {
	SDV: { name: 'Secours du Val', tag: 'SDV', admin: 'nadia' },
	BDC: { name: 'Brigade des Cimes', tag: 'BDC', admin: 'camille' },
}

export const PEOPLE = {
	nadia: ['Nadia Belkacem', 'SDV', 'ADMIN'], theo: ['Théo Marchand', 'SDV', 'EDITOR'],
	thomas: ['Thomas Rivoire', 'SDV'], ines: ['Inès Caradec', 'SDV'],
	lea: ['Léa Fontanel', 'SDV'], salim: ['Salim Haddad', 'SDV'],
	hugo: ['Hugo Mercier', 'SDV'], manon: ['Manon Lefort', 'SDV'],
	karim: ['Karim Ziani', 'SDV'], julie: ['Julie Astier', 'SDV'],
	marc: ['Marc Delorme', 'SDV'], oceane: ['Océane Brun', 'SDV'],
	paul: ['Paul Vasseur', 'SDV'], antoine: ['Antoine Sorel', 'SDV'],
	zoe: ['Zoé Lambert', 'SDV'], rachid: ['Rachid Benali', 'SDV'],
	camille: ['Camille Roche', 'BDC', 'EDITOR'], yann: ['Yann Perrin', 'BDC'],
	sofia: ['Sofia Marchetti', 'BDC'], lucas: ['Lucas Ferry', 'BDC'],
	elise: ['Élise Combaz', 'BDC'],
}

// Bureau : la première personne crée l'Opération, la seconde envoie les Moyens.
export const DESK = ['nadia', 'theo']
export const RESPONDERS = ['camille', 'karim']
export const PERIMETER = { west: 5.75, south: 45.525, east: 5.85, north: 45.6 }
export const ACTIVE = 280 // Opération en cours depuis (minutes)
export const CREATED_DAYS = 9

// [lon, lat] : le parcours est calculé une fois par le service d'itinéraires de l'IGN.
export const LAYERS = [
	{ name: 'Parcours', color: '#ea580c', strokeWidth: 5, features: [
		{ name: 'Grand parcours, 26 km', profile: 'pedestrian', properties: { distance: '26 km', départ: '10 h' }, points: [[5.7949, 45.5554], [5.7962, 45.589], [5.8233, 45.5812], [5.8285, 45.569], [5.831, 45.5557], [5.8323, 45.5485], [5.816, 45.5386], [5.7941, 45.5353], [5.77, 45.5445], [5.7834, 45.5524], [5.7949, 45.5554]] },
	] },
	{ name: 'Parcours court', color: '#0891b2', strokeWidth: 4, defaultVisible: false, features: [
		{ name: 'Rive ouest, 6 km', profile: 'pedestrian', points: [[5.7949, 45.5554], [5.7834, 45.5524], [5.77, 45.5445], [5.7941, 45.5353]] },
	] },
]

export const ASSET_TYPES = {
	ambulance: ['Ambulance', 'vehicle', 'Ambulance'], pied: ['Équipe à pied', 'pedestrian', 'Footprints'],
	bateau: ['Bateau', 'nautical', 'Sailboat'], toutterrain: ['Véhicule tout-terrain', 'vehicle', 'CarFront'],
	camion: ['Camion', 'vehicle', 'Truck'], vtt: ['VTT', 'pedestrian', 'Bike'],
	navette: ['Navette', 'vehicle', 'Bus'], drone: ['Drone', 'aerial', 'Plane'],
}
// Les trois premiers types forment le rail de création de l'App Terrain.
export const POI_TYPES = {
	intervention: ['Intervention', 'HeartPulse', '#dc2626'], danger: ['Danger', 'AlertTriangle', '#d97706', true],
	secours: ['Poste de secours', 'Cross', '#15803d'], ravito: ['Ravitaillement', 'Utensils', '#0e7490'],
	course: ['Départ / Arrivée', 'Flag', '#7c3aed'], parking: ['Parking', 'ParkingCircle', '#475569'],
	dz: ['Pose hélicoptère', 'Wind', '#be185d'],
}
export const ZONE_TYPES = {
	info: ['Secteur', '#2563eb', 'dashed', 2, '#2563eb1a', 'information'],
	accueil: ['Aire d’accueil', '#7c3aed', 'solid', 2, '#7c3aed26', 'information'],
	interdit: ['Accès interdit', '#dc2626', 'solid', 3, '#dc262633', 'interdite'],
}

export const POIS = {
	depart: ['Départ et arrivée', 'course', 5.7949, 45.5554],
	pstLac: ['Poste de secours du lac', 'secours', 5.7921, 45.5581],
	pstNord: ['Poste de secours nord', 'secours', 5.7966, 45.5876],
	pstCretes: ['Poste de secours des crêtes', 'secours', 5.8306, 45.5557],
	pstSud: ['Poste de secours sud', 'secours', 5.8160, 45.5386],
	ravNord: ['Ravito 1, village nord', 'ravito', 5.7951, 45.5843],
	ravCol: ['Ravito 2, le col', 'ravito', 5.8231, 45.5811],
	ravSud: ['Ravito 3, rive sud', 'ravito', 5.7941, 45.5353],
	ravOuest: ['Ravito 4, rive ouest', 'ravito', 5.7683, 45.5445],
	parkNord: ['Parking nord', 'parking', 5.7929, 45.5777],
	parkOuest: ['Parking ouest', 'parking', 5.7820, 45.5553],
	dz: ['Pose hélicoptère, km 13', 'dz', 5.8322, 45.5532],
	eboulement: ['Éboulement sur le sentier', 'danger', 5.8268, 45.5437],
	cheville: ['Entorse de cheville, km 21', 'intervention', 5.7829, 45.5392],
	malaise: ['Malaise, km 16', 'intervention', 5.8213, 45.5448],
	hypo: ['Coup de fatigue, km 11', 'intervention', 5.8265, 45.5698],
}

// Points apparus en cours d'Opération, en minutes avant maintenant. Les autres sont là depuis le début.
export const POI_AGO = { hypo: 120, eboulement: 85, malaise: 74, cheville: 26 }

export const ZONES = [
	['Aire d’arrivée', 'accueil', [[5.7912, 45.5570], [5.7932, 45.5537], [5.7957, 45.5536], [5.7963, 45.5560], [5.7938, 45.5576]]],
	['Secteur des crêtes', 'info', [[5.8185, 45.5840], [5.8275, 45.5840], [5.8325, 45.5650], [5.8365, 45.5560], [5.8365, 45.5455], [5.8285, 45.5455], [5.8265, 45.5560], [5.8225, 45.5700]]],
	['Roselière protégée', 'interdit', [[5.7700, 45.5461], [5.7752, 45.5471], [5.7766, 45.5445], [5.7761, 45.5426], [5.7709, 45.5432]]],
]

export const TEAMS = [['Secteur lac', 'SDV'], ['Secteur crêtes', 'SDV'], ['Logistique', 'SDV'], ['Renfort montagne', 'BDC']]

// path : étapes passées [minutes avant maintenant, lon, lat] ; les trajets entre deux étapes
// suivent routes et sentiers (sauf bateau et drone, en ligne droite).
export const ASSETS = {
	alpha: { name: 'Binôme Alpha', type: 'pied', team: 'Secteur lac', crew: ['lea', 'salim'], battery: 78,
		path: [[270, 5.7949, 45.5554], [240, 5.7921, 45.5581], [150, 5.7921, 45.5581], [96, 5.7683, 45.5445], [24, 5.7683, 45.5445]] },
	ambulance: { name: 'Ambulance 1', type: 'ambulance', team: 'Secteur lac', crew: ['thomas', 'ines'], battery: 91,
		path: [[275, 5.7949, 45.5554], [170, 5.7949, 45.5554], [160, 5.7966, 45.5876], [120, 5.7966, 45.5876], [106, 5.7941, 45.5353], [12, 5.7941, 45.5353]] },
	bateau: { name: 'Vedette Lac', type: 'bateau', team: 'Secteur lac', crew: ['hugo', 'manon'], battery: 66, straight: true, heading: 200, speed: 3,
		path: [[265, 5.7962, 45.5556], [230, 5.8020, 45.5660], [190, 5.8075, 45.5700], [140, 5.8010, 45.5560], [100, 5.8060, 45.5430], [60, 5.7850, 45.5450], [30, 5.7930, 45.5490], [0, 5.8015, 45.5520]] },
	bravo: { name: 'Binôme Bravo', type: 'pied', team: 'Secteur crêtes', crew: ['karim', 'julie'], battery: 59,
		path: [[270, 5.7949, 45.5554], [255, 5.8233, 45.5812], [150, 5.831, 45.5557], [60, 5.831, 45.5557]] },
	vigie: { name: 'Vigie du col', type: 'pied', team: 'Secteur crêtes', crew: ['oceane'], battery: 47,
		path: [[270, 5.7949, 45.5554], [255, 5.8233, 45.5812], [90, 5.8233, 45.5812], [0, 5.8274, 45.5655]] },
	quad: { name: 'Quad', type: 'toutterrain', team: 'Secteur crêtes', crew: ['marc'], battery: 83,
		path: [[262, 5.7949, 45.5554], [230, 5.8160, 45.5386], [40, 5.8160, 45.5386]] },
	ravito: { name: 'Camion ravito', type: 'camion', team: 'Logistique', crew: ['paul', 'antoine'], battery: 88,
		path: [[290, 5.7949, 45.5554], [270, 5.7951, 45.5843], [220, 5.7951, 45.5843], [200, 5.8231, 45.5811], [90, 5.8231, 45.5811], [70, 5.7949, 45.5554], [20, 5.7949, 45.5554]] },
	balisage: { name: 'VTT balisage', type: 'vtt', team: 'Logistique', crew: ['zoe'], battery: 71,
		path: [[280, 5.7949, 45.5554], [200, 5.7962, 45.589], [130, 5.7929, 45.5777], [25, 5.7929, 45.5777]] },
	navette: { name: 'Navette coureurs', type: 'navette', team: 'Logistique', crew: ['rachid'], battery: 95,
		path: [[250, 5.7949, 45.5554], [180, 5.7929, 45.5777], [150, 5.7949, 45.5554], [80, 5.8160, 45.5386], [55, 5.7820, 45.5553]] },
	cimes1: { name: 'Cimes 1', type: 'toutterrain', team: 'Renfort montagne', crew: ['camille', 'yann'], battery: 80,
		path: [[240, 5.7949, 45.5554], [205, 5.8233, 45.5812], [14, 5.8233, 45.5812]] },
	cimes2: { name: 'Cimes 2', type: 'pied', team: 'Renfort montagne', crew: ['sofia', 'lucas'], battery: 62,
		path: [[240, 5.8233, 45.5812], [180, 5.8285, 45.569], [70, 5.8322, 45.5532]] },
	drone: { name: 'Drone Cimes', type: 'drone', team: 'Renfort montagne', crew: ['elise'], battery: 34, straight: true, pause: 9,
		path: [[200, 5.8160, 45.5386], [170, 5.8290, 45.5470], [140, 5.8160, 45.5386], [110, 5.8240, 45.5600], [80, 5.8160, 45.5386], [45, 5.8330, 45.5530], [12, 5.8168, 45.5400]] },
}

// Dépêches en cours : part = fraction du trajet déjà faite à l'heure du semis.
export const DISPATCHES = [
	{ ago: 24, asset: 'alpha', poi: 'cheville', part: 0.62, speed: 1.6 },
	{ ago: 12, asset: 'ambulance', poi: 'cheville', part: 0.3, speed: 9 },
	{ ago: 14, asset: 'cimes1', poi: 'dz', part: 0.55, speed: 7 },
	{ ago: 20, asset: 'ravito', poi: 'ravSud', part: 0.4, speed: 11 },
	{ ago: 25, asset: 'balisage', poi: 'ravNord', part: 0.45, speed: 3 },
]
export const TOURS = { ravito: ['ravOuest', 'parkOuest', 'depart'], balisage: ['pstNord', 'ravCol'] }
export const ARRIVED = [{ ago: 72, asset: 'quad', poi: 'malaise', after: 9 }, { ago: 66, asset: 'bravo', poi: 'pstCretes', after: 6 }]

// Sorties en solo : depuis combien de minutes, prochain Check-in dans combien de minutes.
export const SOLO = { vigie: { since: 48, planned: 120, every: 30, next: 12 } }

// [minutes avant maintenant, auteur, fil, texte, urgent] — fil : all, team:<nom>, asset:<clé>
export const MESSAGES = [
	[245, 'nadia', 'all', 'Bonjour à toutes et tous. Départ à 10 h, 412 coureurs. Dernier passage prévu au col à 13 h 30. Bonne journée !'],
	[238, 'theo', 'team:Logistique', 'Le ravito 2 ouvre à 11 h. Pensez aux bidons d’eau, il va faire doux.'],
	[236, 'paul', 'asset:ravito', 'Ravito 1 installé, on monte au col.'],
	[176, 'julie', 'asset:bravo', 'Premiers coureurs au km 11, tout va bien.'],
	[131, 'nadia', 'team:Secteur crêtes', 'Le vent se lève sur les crêtes. Restez à l’abri des arbres entre deux passages.'],
	[73, 'theo', 'asset:quad', 'Malaise signalé au km 16. Vous êtes les plus proches, je vous envoie le point.', true],
	[61, 'marc', 'asset:quad', 'Sur place. Coureuse consciente, elle se repose. On reste avec elle.'],
	[58, 'nadia', 'asset:quad', 'Bien reçu, merci Marc.'],
	[47, 'karim', 'asset:bravo', 'Serre-file passé au col du milieu, 3 abandons notés.'],
	[27, 'zoe', 'asset:balisage', 'Balisage retiré jusqu’au parking nord.'],
	[25, 'theo', 'asset:alpha', 'Entorse au km 21, coureur assis au bord du chemin. Vous pouvez y aller ?', true],
	[23, 'lea', 'asset:alpha', 'On y va, 15 minutes à pied.'],
	[13, 'theo', 'asset:alpha', 'L’ambulance vous rejoint par la route du sud.'],
	[11, 'thomas', 'asset:ambulance', 'En route, on prend la route du bord du lac.'],
	[8, 'salim', 'asset:alpha', 'On voit le coureur. Il nous faut une attelle.'],
	[6, 'theo', 'asset:alpha', 'Bien noté, l’ambulance en a deux.'],
	[5, 'yann', 'asset:cimes1', 'Piste sèche, on arrive au point de pose dans 10 minutes.'],
	[3, 'hugo', 'asset:bateau', 'Rien à signaler sur le lac.'],
	[2, 'lea', 'asset:alpha', 'Bien reçu, merci !'],
]
export const LOG = [
	[250, 'nadia', 'Briefing sécurité fait avec les deux organisations.'],
	[240, 'nadia', 'Départ donné, 412 coureurs.'],
	[128, 'theo', 'Rafales à 45 km/h annoncées sur les crêtes jusqu’à 15 h.', '3'],
	[84, 'nadia', 'Éboulement sur le sentier au km 15, passage dévié par le haut.', '4'],
	[46, 'theo', '3 abandons, navette envoyée au poste de secours sud.'],
]

// Prises de vue
export const STYLE = 'streets'
export const VIEWS = { large: 'lat=45.5615&lon=5.7985&zoom=12.75', pres: 'lat=45.5415&lon=5.7845&zoom=14.4', messages: 'lat=45.5415&lon=5.784&zoom=13.6' }
export const THREAD = 'Binôme Alpha'
export const ALERT = { kind: 'sos', asset: 'vigie' }
