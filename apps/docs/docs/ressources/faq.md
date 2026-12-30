---
sidebar_position: 1
title: FAQ
icon: circle-question-mark
description: Les questions qu'on nous pose le plus.
share_title: "Questions fréquentes"
share_description: "Les questions sur Faufil qui n'ont pas leur propre page."
questions: 3
---

# FAQ

Les questions qui n'ont pas leur page. Pour le reste, suivez les rubriques : par exemple
[Statuts et pause](/equipe/statuts-et-pause) pour masquer sa position, ou
[Clôture et données](/apres/cloture-et-donnees) pour la durée de conservation.

## Compte

### Faut-il un compte par organisation ?

Non. Vous gardez une **identité unique** à travers toutes vos organisations.

### Comment télécharger mes données ?

Dans l'App Coordination, **Paramètres › Mes données › Télécharger mes données**. Dans l'App
Terrain, **Plus › Compte et données › Télécharger mes données** ouvre la même page dans le
navigateur.

Le zip contient votre profil, vos positions, vos messages, vos affectations et vos alertes. Le
détail est dans [Télécharger mes données](/app-coordination/connexion#télécharger-mes-données).

### Comment supprimer mon compte ?

Directement dans l'app, **App Terrain comme App Coordination**, depuis les réglages de compte.
Pas besoin d'écrire à l'équipe Faufil.

Un écran d'avertissement rappelle que l'action est **immédiate et irréversible**, puis vous
confirmez.

:::reperes[Ce qui se passe]

- **Supprimé** Votre compte : e-mail, nom, identifiants, sessions.
- **Clôturé** Vos affectations en cours.
- **Anonymisé** Votre historique de positions. Les lignes restent, sans votre identité.
- **Gardé** Vos entrées manuelles du Journal restent attribuées, pour l'imputabilité.

:::

- **Cas particulier** : la suppression est refusée si vous êtes le **dernier Admin d'une
  organisation** qui compte d'autres membres. Nommez d'abord un autre Admin.
- Si vous **ne pouvez plus vous connecter**, une page web de demande manuelle reste disponible.

## Logiciel libre

### Le code est-il public ?

Oui, sur [GitHub](https://github.com/faufil/faufil), sous licence GNU AGPL. Vous pouvez l'utiliser, le modifier et le
redistribuer. Si vous proposez une version modifiée à d'autres personnes par le réseau, vous devez
leur donner accès à son code.

L'App Terrain utilise un module de localisation propriétaire, que cette licence ne couvre pas. Le
détail est dans [LICENSING.md](https://github.com/faufil/faufil/blob/main/LICENSING.md), en anglais.

### Puis-je installer Faufil sur mon serveur ?

Oui, gratuitement. Il faut un serveur Linux avec Docker, un nom de domaine et un compte d'envoi
d'e-mails. Voir [Héberger votre propre instance](/auto-hebergement), et
[ce qui diffère](/auto-hebergement#ce-qui-diffère-de-linstance-du-projet) de l'instance du projet.

### Comment signaler un défaut ou proposer une idée ?

Dans l'app : **Envoyer un retour** dans l'App Coordination, **Plus › Signaler un problème** dans
l'App Terrain. Ou ouvrez un [ticket sur GitHub](https://github.com/faufil/faufil/issues). Il est public : n'y mettez ni nom, ni
position, ni capture d'une Opération réelle.

Pour une faille de sécurité, n'ouvrez pas de ticket. Écrivez à
[hello@faufil.org](mailto:hello@faufil.org) ou faites un
[signalement privé sur GitHub](https://github.com/faufil/faufil/security/advisories/new).

### Puis-je proposer du code ?

Pas encore : aucune contribution de code extérieure n'est intégrée pour l'instant. Les raisons et
la marche à suivre sont dans [CONTRIBUTING.md](https://github.com/faufil/faufil/blob/main/CONTRIBUTING.md), en anglais.
