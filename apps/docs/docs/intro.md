---
sidebar_position: 1
slug: /
title: Accueil
icon: house
description: Une page par fonction, avec ce qui se passe à la coordination et sur le terrain.
share_title: "Documentation"
share_description: "Le mode d'emploi de Faufil, pour la coordination dans le navigateur et pour le terrain sur le téléphone."
hide_table_of_contents: true
---

# Documentation Faufil

<HomeSearch />

<Shortcuts>
<Shortcut to="/securite/sos">SOS</Shortcut>
<Shortcut to="/equipe/inviter#par-qr-code">Inviter par QR code</Shortcut>
<Shortcut to="/carte/hors-ligne">Carte hors ligne</Shortcut>
<Shortcut to="/app-terrain/depannage#ma-position-ne-remonte-pas" icon="locate-fixed">Position absente</Shortcut>
</Shortcuts>

## Pour démarrer

<Journeys>
<Journey icon="smartphone" title="Vous êtes sur le terrain" to="/demarrage-rapide#terrain">

Avec l'App Terrain, sur votre téléphone.

1. [Installer l'app](/demarrage-rapide#terrain)
2. [Rejoindre l'opération avec le QR code](/equipe/inviter#rejoindre-avec-un-qr-code)
3. [Autoriser la position](/app-terrain/suivi-position#autorisations-à-accorder)
4. [Télécharger la carte](/carte/hors-ligne#préparer-le-téléphone-avant-une-zone-blanche)

</Journey>
<Journey icon="monitor" title="Vous êtes à la coordination" to="/demarrage-rapide#coordination">

Avec l'App Coordination, dans le navigateur.

1. [Créer les Moyens](/equipe/moyens-et-equipes#créer-les-moyens-et-les-équipes)
2. [Inviter des Participants](/equipe/inviter#côté-coordination)
3. [Définir la zone couverte](/carte/hors-ligne#activer)
4. [Activer le SOS](/securite/sos#activer)

</Journey>
<Journey icon="server" title="Vous installez le serveur" to="/auto-hebergement">

Avec Docker, sur votre propre machine.

1. [Vérifier les prérequis](/auto-hebergement/prerequis)
2. [Installer Faufil](/auto-hebergement/installation)
3. [Connecter l'App Terrain](/auto-hebergement/applications#app-terrain)
4. [Régler les sauvegardes](/auto-hebergement/sauvegardes)

</Journey>
</Journeys>

<HomeSections sections={['/securite', '/equipe', '/carte', '/pilotage', '/apres']} />

<HomeVideos title="En vidéo" all="/videos" label="Toutes les vidéos">

<HomeVideo video="app-coordination/sos" />
<HomeVideo video="app-coordination/envoyer-un-moyen" />
<HomeVideo video="app-coordination/messages" />

</HomeVideos>
