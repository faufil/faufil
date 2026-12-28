import type { SidebarsConfig } from '@docusaurus/plugin-content-docs'
import { page, section } from './src/sidebar-items'

// Menu écrit à la main, en neuf rubriques. Une page visible y figure,
// sauf les deux présentations (`/app-terrain`, `/app-coordination`), qui gardent le menu par
// `displayed_sidebar`.

const sidebars: SidebarsConfig = {
	main: [
		page('intro', 'Accueil'),
		section('Démarrer', 'demarrer', [
			page('demarrage-rapide'),
			page('app-terrain/installation/android'),
			page('app-terrain/installation/ios', 'Installer sur iPhone'),
			page('app-terrain/connexion'),
			page('app-terrain/suivi-position'),
			page('app-terrain/utilisation', "Utiliser l'App Terrain"),
		]),
		section('Sécurité', 'securite', [
			page('securite/sos'),
			page('securite/partir-en-solo'),
			page('securite/alertes'),
		]),
		section('Équipe', 'equipe', [
			page('equipe/inviter'),
			page('equipe/moyens-et-equipes'),
			page('equipe/statuts-et-pause'),
			page('equipe/roles'),
		]),
		section('Carte', 'carte', [
			page('carte/poi'),
			page('carte/zones'),
			page('carte/calques'),
			page('carte/hors-ligne'),
			page('carte/mesurer'),
		]),
		section('Pilotage', 'pilotage', [
			page('app-coordination/pilotage-temps-reel', "Vue d'ensemble"),
			page('pilotage/messages'),
			page('pilotage/envoyer-un-moyen'),
			page('pilotage/routage'),
		]),
		section("Après l'opération", 'apres', [
			page('apres/journal-et-export'),
			page('apres/cloture-et-donnees'),
			page('app-coordination/apres-operation'),
		]),
		section('Administrer', 'administrer', [
			page('app-coordination/connexion', "Se connecter à l'App Coordination"),
			page('app-coordination/administration', 'Organisations et opérations'),
			page('app-coordination/administration-instance'),
			page('app-coordination/balises'),
			page('app-coordination/agents'),
			page('app-coordination/applications-autorisees'),
		]),
		section('Développeurs', 'developpeurs', [
			page('developpeurs/demarrer'),
			page('developpeurs/autorisation'),
			page('developpeurs/permissions'),
			page('developpeurs/reference'),
			page('developpeurs/regles'),
			page('developpeurs/exemple'),
		]),
		section('Aide', 'aide', [
			page('videos/index', 'En vidéo'),
			page('app-terrain/depannage', "Dépannage de l'App Terrain"),
			page('app-coordination/depannage', "Dépannage de l'App Coordination"),
			page('ressources/faq', 'Questions fréquentes'),
			page('concepts/vocabulaire', 'Vocabulaire'),
			page('ressources/securite-confidentialite'),
			page('ressources/notes-de-version', 'Notes de version'),
		]),
	],
}

export default sidebars
