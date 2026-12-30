---
sidebar_position: 1
slug: /
title: Home
icon: house
description: One page per feature, with what happens at coordination and in the field.
share_title: "Documentation"
share_description: "The Faufil user guide, for coordination in the browser and for the field on the phone."
hide_table_of_contents: true
---

# Faufil documentation

<HomeSearch />

<Shortcuts>
<Shortcut to="/securite/sos">SOS</Shortcut>
<Shortcut to="/equipe/inviter#par-qr-code">Invite by QR code</Shortcut>
<Shortcut to="/carte/hors-ligne">Offline map</Shortcut>
<Shortcut to="/app-terrain/depannage#ma-position-ne-remonte-pas" icon="locate-fixed">Missing position</Shortcut>
</Shortcuts>

## Get started {#pour-démarrer}

<Journeys>
<Journey icon="smartphone" title="You are in the field" to="/demarrage-rapide#terrain">

With the Field App, on your phone.

1. [Install the app](/demarrage-rapide#terrain)
2. [Join the Operation with the QR code](/equipe/inviter#rejoindre-avec-un-qr-code)
3. [Allow location](/app-terrain/suivi-position#autorisations-à-accorder)
4. [Download the map](/carte/hors-ligne#préparer-le-téléphone-avant-une-zone-blanche)

</Journey>
<Journey icon="monitor" title="You are at coordination" to="/demarrage-rapide#coordination">

With Faufil Coordination, in the browser.

1. [Create the Assets](/equipe/moyens-et-equipes#créer-les-moyens-et-les-équipes)
2. [Invite Participants](/equipe/inviter#côté-coordination)
3. [Define the covered area](/carte/hors-ligne#activer)
4. [Turn on SOS](/securite/sos#activer)

</Journey>
<Journey icon="server" title="You are installing the server" to="/auto-hebergement">

With Docker, on your own machine.

1. [Check the requirements](/auto-hebergement/prerequis)
2. [Install Faufil](/auto-hebergement/installation)
3. [Connect the Field App](/auto-hebergement/applications#app-terrain)
4. [Set up backups](/auto-hebergement/sauvegardes)

</Journey>
</Journeys>

<HomeSections sections={['/securite', '/equipe', '/carte', '/pilotage', '/apres']} />

<HomeVideos title="Videos" all="/videos" label="All videos">

<HomeVideo video="app-coordination/sos" />
<HomeVideo video="app-coordination/envoyer-un-moyen" />
<HomeVideo video="app-coordination/messages" />

</HomeVideos>
