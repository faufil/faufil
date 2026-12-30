// Les appareils de la page « Trackers compatibles ». Une fiche ne s'écrit qu'ici, en
// français et en anglais. Pas de logo ni de photo de fabricant : les dessins sont à nous
// (`components/TrackerDrawing.tsx`) et le nom est en texte. Un texte sans traduction est
// identique dans les deux langues.

import type { TrackerDrawingName } from './components/TrackerDrawing'

export type Text = string | { fr: string; en: string }

export type TrackerFamily = 'phone' | 'radio' | 'gps' | 'satellite' | 'tag'

/** Pris en charge, prévu (ticket ouvert), à l'étude, pas adapté. */
export type TrackerLevel = 'supported' | 'planned' | 'study' | 'unsuitable'

/** `maker` : la fonction existe, mais n'arrive que chez le fabricant. */
export type FeatureState = 'yes' | 'planned' | 'study' | 'maker' | 'no'

export type TrackerFeature = 'position' | 'sos' | 'messages' | 'points'

export type Tracker = {
	id: string
	maker: Text
	name: Text
	family: TrackerFamily
	drawing: TrackerDrawingName
	level: TrackerLevel
	description: Text
	features: Record<TrackerFeature, FeatureState>
	protocol: Text
	/** Portée donnée par le fabricant, ou réseau dont l'appareil dépend. */
	range: Text
	battery?: Text
	subscription: Text
	/** Page d'où viennent les caractéristiques. */
	source: { label: Text; url: string }
}

export const TRACKERS: Tracker[] = [
	{
		id: 'phone',
		maker: { fr: 'Android et iPhone', en: 'Android and iPhone' },
		name: { fr: "Téléphone avec l'App Terrain", en: 'Phone with the Field app' },
		family: 'phone',
		drawing: 'phone',
		level: 'supported',
		description: {
			fr: 'Suivi en continu, écran verrouillé compris.',
			en: 'Continuous tracking, including with the screen locked.',
		},
		features: { position: 'yes', sos: 'yes', messages: 'yes', points: 'yes' },
		protocol: { fr: 'Internet (4G, 5G, Wi-Fi)', en: 'Internet (4G, 5G, Wi-Fi)' },
		range: {
			fr: 'Couverture internet. Hors réseau, envoi différé.',
			en: 'Internet coverage. Offline, sent later.',
		},
		battery: { fr: 'Selon le téléphone', en: 'Depends on the phone' },
		subscription: { fr: 'Forfait mobile', en: 'Mobile plan' },
		source: {
			label: { fr: 'Suivi de position', en: 'Position tracking' },
			url: '/app-terrain/suivi-position',
		},
	},
	{
		id: 't1000-e',
		maker: 'Seeed Studio',
		name: 'SenseCAP T1000-E',
		family: 'radio',
		drawing: 'card',
		level: 'planned',
		description: {
			fr: 'Balise radio au format carte bancaire, avec GPS. Se relie au téléphone en Bluetooth.',
			en: 'Radio beacon the size of a bank card, with GPS. Connects to the phone over Bluetooth.',
		},
		features: { position: 'planned', sos: 'planned', messages: 'planned', points: 'no' },
		protocol: { fr: 'MeshCore (radio LoRa, 868 MHz)', en: 'MeshCore (LoRa radio, 868 MHz)' },
		range: { fr: '2 à 8 km selon le fabricant', en: '2 to 8 km according to the maker' },
		battery: { fr: 'Batterie 700 mAh', en: '700 mAh battery' },
		subscription: { fr: 'Aucun', en: 'None' },
		source: {
			label: { fr: 'Fiche technique Seeed', en: 'Seeed datasheet' },
			url: 'https://files.seeedstudio.com/wiki/SenseCAP/SenseCAP_T1000-E_General_Datasheet.pdf',
		},
	},
	{
		id: 'wismesh-tag',
		maker: 'RAKwireless',
		name: 'WisMesh Tag',
		family: 'radio',
		drawing: 'badge',
		level: 'planned',
		description: {
			fr: 'Balise radio compacte, avec GPS. Se relie au téléphone en Bluetooth.',
			en: 'Compact radio beacon, with GPS. Connects to the phone over Bluetooth.',
		},
		features: { position: 'planned', sos: 'planned', messages: 'planned', points: 'no' },
		protocol: { fr: 'MeshCore (radio LoRa, 868 MHz)', en: 'MeshCore (LoRa radio, 868 MHz)' },
		range: { fr: 'Non communiquée', en: 'Not published' },
		battery: { fr: 'Batterie 1000 mAh', en: '1000 mAh battery' },
		subscription: { fr: 'Aucun', en: 'None' },
		source: {
			label: { fr: 'Page RAKwireless', en: 'RAKwireless page' },
			url: 'https://docs.rakwireless.com/product-categories/meshtastic/wismesh-tag/overview',
		},
	},
	{
		id: 't-echo',
		maker: 'LILYGO',
		name: 'T-Echo',
		family: 'radio',
		drawing: 'screen',
		level: 'planned',
		description: {
			fr: 'Balise radio à écran, avec GPS. Se relie au téléphone en Bluetooth.',
			en: 'Radio beacon with a screen and GPS. Connects to the phone over Bluetooth.',
		},
		features: { position: 'planned', sos: 'planned', messages: 'planned', points: 'no' },
		protocol: { fr: 'MeshCore (radio LoRa, 868 MHz)', en: 'MeshCore (LoRa radio, 868 MHz)' },
		range: { fr: 'Non communiquée', en: 'Not published' },
		battery: { fr: 'Batterie 850 mAh', en: '850 mAh battery' },
		subscription: { fr: 'Aucun', en: 'None' },
		source: {
			label: { fr: 'Page LILYGO', en: 'LILYGO page' },
			url: 'https://lilygo.cc/en-pl/products/t-echo-meshtastic',
		},
	},
	{
		id: 't114',
		maker: 'Heltec',
		name: 'Mesh Node T114',
		family: 'radio',
		drawing: 'board',
		level: 'planned',
		description: {
			fr: 'Carte électronique à assembler. GPS, écran et batterie en option.',
			en: 'Circuit board to assemble. GPS, screen and battery are optional.',
		},
		features: { position: 'planned', sos: 'planned', messages: 'planned', points: 'no' },
		protocol: { fr: 'MeshCore (radio LoRa, 868 MHz)', en: 'MeshCore (LoRa radio, 868 MHz)' },
		range: { fr: 'Non communiquée', en: 'Not published' },
		battery: { fr: 'Selon la batterie ajoutée', en: 'Depends on the added battery' },
		subscription: { fr: 'Aucun', en: 'None' },
		source: {
			label: { fr: 'Page Heltec', en: 'Heltec page' },
			url: 'https://wiki.heltec.org/docs/devices/open-source-hardware/nrf52840-series/mesh-node-t114/',
		},
	},
	{
		id: 'fmc920',
		maker: 'Teltonika',
		name: 'FMC920',
		family: 'gps',
		drawing: 'box',
		level: 'planned',
		description: {
			fr: 'Boîtier GPS à installer dans un véhicule.',
			en: 'GPS unit to install in a vehicle.',
		},
		features: { position: 'planned', sos: 'no', messages: 'no', points: 'no' },
		protocol: {
			fr: 'Teltonika, par Traccar (4G Cat 1, 2G)',
			en: 'Teltonika, through Traccar (4G Cat 1, 2G)',
		},
		range: { fr: 'Couverture du réseau mobile', en: 'Mobile network coverage' },
		battery: { fr: 'Alimentation du véhicule (10 à 30 V)', en: 'Vehicle power (10 to 30 V)' },
		subscription: { fr: 'Carte SIM, données et SMS', en: 'SIM card, data and SMS' },
		source: {
			label: { fr: 'Page Teltonika', en: 'Teltonika page' },
			url: 'https://wiki.teltonika-gps.com/view/FMC920_General_description',
		},
	},
	{
		id: 'gl320mg',
		maker: 'Queclink',
		name: 'GL320MG',
		family: 'gps',
		drawing: 'pager',
		level: 'planned',
		description: {
			fr: 'Traceur GPS portable, pour une personne ou un objet.',
			en: 'Portable GPS tracker, for a person or an object.',
		},
		features: { position: 'planned', sos: 'no', messages: 'no', points: 'no' },
		protocol: {
			fr: 'Queclink, par Traccar (LTE-M, NB-IoT, 2G)',
			en: 'Queclink, through Traccar (LTE-M, NB-IoT, 2G)',
		},
		range: { fr: 'Couverture du réseau mobile', en: 'Mobile network coverage' },
		battery: { fr: '260 h, une position toutes les 5 min', en: '260 h, one position every 5 min' },
		subscription: { fr: 'Carte SIM avec données', en: 'SIM card with data' },
		source: {
			label: { fr: 'Fiche Visiotech', en: 'Visiotech page' },
			url: 'https://fr.visiotechsecurity.com/en/products/mobility/trackers-884/queclink-883/ql-gl320mg-detail',
		},
	},
	{
		id: 'spot-gen4',
		maker: 'SPOT',
		name: 'Gen4',
		family: 'satellite',
		drawing: 'spot',
		level: 'planned',
		description: {
			fr: 'Émetteur satellite à piles. Position lue dans le flux partagé SPOT.',
			en: 'Battery-powered satellite transmitter. Position read from the SPOT shared feed.',
		},
		features: { position: 'planned', sos: 'maker', messages: 'no', points: 'no' },
		protocol: { fr: 'Flux SPOT (satellites Globalstar)', en: 'SPOT feed (Globalstar satellites)' },
		range: { fr: 'Couverture Globalstar, ciel dégagé', en: 'Globalstar coverage, open sky' },
		battery: { fr: '4 piles AAA', en: '4 AAA batteries' },
		subscription: 'SPOT',
		source: {
			label: { fr: 'Page SPOT', en: 'SPOT page' },
			url: 'https://findmespot.com/en-gb/products-services/spot-gen4',
		},
	},
	{
		id: 'spot-trace',
		maker: 'SPOT',
		name: 'Trace',
		family: 'satellite',
		drawing: 'puck',
		level: 'planned',
		description: {
			fr: 'Traceur satellite pour véhicule ou matériel, sans bouton SOS. Position lue dans le flux partagé SPOT.',
			en: 'Satellite tracker for a vehicle or equipment, without an SOS button. Position read from the SPOT shared feed.',
		},
		features: { position: 'planned', sos: 'no', messages: 'no', points: 'no' },
		protocol: { fr: 'Flux SPOT (satellites Globalstar)', en: 'SPOT feed (Globalstar satellites)' },
		range: { fr: 'Couverture Globalstar, ciel dégagé', en: 'Globalstar coverage, open sky' },
		battery: { fr: '4 piles AAA ou câble USB', en: '4 AAA batteries or USB cable' },
		subscription: 'SPOT',
		source: {
			label: { fr: 'Page SPOT', en: 'SPOT page' },
			url: 'https://findmespot.com/products-services/spot-trace',
		},
	},
	{
		id: 'inreach-mini-2',
		maker: 'Garmin',
		name: 'inReach Mini 2',
		family: 'satellite',
		drawing: 'inreach',
		level: 'planned',
		description: {
			fr: 'Communicateur satellite. Position lue dans la page MapShare.',
			en: 'Satellite communicator. Position read from the MapShare page.',
		},
		features: { position: 'planned', sos: 'maker', messages: 'no', points: 'no' },
		protocol: { fr: 'MapShare (satellites Iridium)', en: 'MapShare (Iridium satellites)' },
		range: { fr: 'Couverture Iridium, ciel dégagé', en: 'Iridium coverage, open sky' },
		battery: {
			fr: '14 jours, une position toutes les 10 min',
			en: '14 days, one position every 10 min',
		},
		subscription: 'Garmin',
		source: {
			label: { fr: 'Page Iridium', en: 'Iridium page' },
			url: 'https://www.iridium.com/products/inreach-mini-2',
		},
	},
	{
		id: 'inreach-messenger',
		maker: 'Garmin',
		name: 'inReach Messenger',
		family: 'satellite',
		drawing: 'messenger',
		level: 'planned',
		description: {
			fr: 'Communicateur satellite. Position lue dans la page MapShare.',
			en: 'Satellite communicator. Position read from the MapShare page.',
		},
		features: { position: 'planned', sos: 'maker', messages: 'no', points: 'no' },
		protocol: { fr: 'MapShare (satellites Iridium)', en: 'MapShare (Iridium satellites)' },
		range: { fr: 'Couverture Iridium, ciel dégagé', en: 'Iridium coverage, open sky' },
		battery: {
			fr: '28 jours, une position toutes les 10 min',
			en: '28 days, one position every 10 min',
		},
		subscription: 'Garmin',
		source: {
			label: { fr: 'Page Iridium', en: 'Iridium page' },
			url: 'https://www.iridium.com/products/inreach-messenger',
		},
	},
	{
		id: 'zoleo',
		maker: 'ZOLEO',
		name: { fr: 'Communicateur satellite', en: 'Satellite communicator' },
		family: 'satellite',
		drawing: 'zoleo',
		level: 'study',
		description: {
			fr: 'Communicateur satellite relié au téléphone.',
			en: 'Satellite communicator connected to the phone.',
		},
		features: { position: 'study', sos: 'study', messages: 'study', points: 'no' },
		protocol: {
			fr: 'Serveur de ZOLEO (satellites Iridium)',
			en: 'ZOLEO server (Iridium satellites)',
		},
		range: { fr: 'Couverture Iridium, ciel dégagé', en: 'Iridium coverage, open sky' },
		battery: { fr: '200 h en veille', en: '200 h standby' },
		subscription: 'ZOLEO',
		source: {
			label: { fr: 'Page ZOLEO', en: 'ZOLEO page' },
			url: 'https://support.zoleo.com/hc/en-us/articles/42175074969364-ZOLEO-Features-and-Technical-Specs',
		},
	},
	{
		id: 'bivy-stick',
		maker: 'ACR',
		name: 'Bivy Stick',
		family: 'satellite',
		drawing: 'stick',
		level: 'unsuitable',
		description: {
			fr: 'Communicateur satellite relié au téléphone. Aucun accès officiel connu à la position.',
			en: 'Satellite communicator connected to the phone. No known official access to its position.',
		},
		features: { position: 'no', sos: 'maker', messages: 'no', points: 'no' },
		protocol: {
			fr: 'App du fabricant (satellites Iridium)',
			en: 'Maker’s app (Iridium satellites)',
		},
		range: { fr: 'Couverture Iridium, ciel dégagé', en: 'Iridium coverage, open sky' },
		battery: { fr: 'Environ 100 h de suivi', en: 'About 100 h of tracking' },
		subscription: 'ACR',
		source: {
			label: { fr: 'Page ACR', en: 'ACR page' },
			url: 'https://www.acrartex.com/products/bivy-stick/',
		},
	},
	{
		id: 'airtag',
		maker: 'Apple',
		name: 'AirTag',
		family: 'tag',
		drawing: 'disc',
		level: 'unsuitable',
		description: {
			fr: 'Étiquette pour objets. Aucun accès officiel connu à la position.',
			en: 'Tag for objects. No known official access to its position.',
		},
		features: { position: 'no', sos: 'no', messages: 'no', points: 'no' },
		protocol: { fr: 'Bluetooth et réseau Localiser', en: 'Bluetooth and Find My network' },
		range: {
			fr: 'Bluetooth, puis appareils Apple à proximité',
			en: 'Bluetooth, then nearby Apple devices',
		},
		battery: { fr: 'Pile CR2032', en: 'CR2032 battery' },
		subscription: { fr: 'Aucun', en: 'None' },
		source: {
			label: { fr: 'Page Apple', en: 'Apple page' },
			url: 'https://support.apple.com/111847',
		},
	},
	{
		id: 'smarttag2',
		maker: 'Samsung',
		name: 'Galaxy SmartTag2',
		family: 'tag',
		drawing: 'loop',
		level: 'unsuitable',
		description: {
			fr: 'Étiquette pour objets. Aucun accès officiel connu à la position.',
			en: 'Tag for objects. No known official access to its position.',
		},
		features: { position: 'no', sos: 'no', messages: 'no', points: 'no' },
		protocol: { fr: 'Bluetooth et réseau Galaxy', en: 'Bluetooth and Galaxy network' },
		range: {
			fr: '120 m en Bluetooth, puis appareils Galaxy à proximité',
			en: '120 m over Bluetooth, then nearby Galaxy devices',
		},
		subscription: { fr: 'Aucun', en: 'None' },
		source: {
			label: { fr: 'Page Samsung', en: 'Samsung page' },
			url: 'https://news.samsung.com/us/introducing-new-samsung-galaxy-smarttag2/',
		},
	},
	{
		id: 'finetrack-duo',
		maker: 'UGREEN',
		name: 'FineTrack Duo',
		family: 'tag',
		drawing: 'tag',
		level: 'unsuitable',
		description: {
			fr: 'Étiquette pour objets. Aucun accès officiel connu à la position.',
			en: 'Tag for objects. No known official access to its position.',
		},
		features: { position: 'no', sos: 'no', messages: 'no', points: 'no' },
		protocol: {
			fr: 'Bluetooth, Google Find Hub ou Apple Localiser',
			en: 'Bluetooth, Google Find Hub or Apple Find My',
		},
		range: {
			fr: 'Bluetooth, puis téléphones Android ou Apple à proximité',
			en: 'Bluetooth, then nearby Android or Apple phones',
		},
		subscription: { fr: 'Aucun', en: 'None' },
		source: {
			label: { fr: 'Page UGREEN', en: 'UGREEN page' },
			url: 'https://www.ugreen.com/en-au/products/au-75646p',
		},
	},
]
