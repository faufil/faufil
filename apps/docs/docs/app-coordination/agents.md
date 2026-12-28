---
sidebar_position: 7
title: Agents
icon: bot
description: Brancher un outil sur une Opération.
share_title: "Agents et accès MCP"
share_description: "Créer un compte sans mot de passe, avec une clé, pour brancher un outil sur Faufil."
---

# Agents : brancher un client MCP

Un **Agent** est un compte de l'instance qui n'a ni mot de passe ni lien de connexion : il ne
s'identifie que par une **clé**. Un client MCP (Claude Code, un connecteur de Claude, un client
branché sur un modèle local) se connecte avec cette clé et lit, ou agit, sur l'instance avec les
Rôles qu'on a donnés à l'Agent.

Le point de connexion est `/mcp` sur l'adresse de l'API, en HTTP (transport « Streamable HTTP » de la
spécification MCP). Il est identique en développement, en auto-hébergé et sur le cloud.

## Créer un Agent et le faire entrer dans une Organisation

1. **Créez l'Agent.**\
   Un **Gestionnaire d'instance** ouvre l'Administration d'instance, **Accès externes ›
   Agents**, et clique **Créer un agent**. Il lui donne un nom (« Agent debug »), visible au
   Journal sur chacune de ses actions.
2. **Faites-le entrer dans vos Organisations.**\
   La même fenêtre liste les Organisations dont vous êtes Admin : cochez celles où l'Agent
   entre et choisissez son Rôle d'Organisation, puis cliquez **Créer et brancher**. Sans
   Organisation, l'Agent ne voit rien.
3. **Copiez la clé tout de suite.**\
   La fenêtre **Brancher** la montre **une seule fois**, avec la commande ou les réglages prêts
   à copier pour chaque client (voir [Brancher un client](#brancher-un-client)). Elle attend
   ensuite le premier appel de l'Agent et affiche **Branché**.
4. **Pour une autre Organisation**, son Admin clique **Inviter › Un agent** dans la page
   **Personnes**, puis choisit l'Agent et son Rôle d'Organisation.
5. **Faites-le entrer dans une Opération.**\
   Comme une personne : un Admin ou un Éditeur de l'Opération l'ajoute, ou l'Agent s'y met
   lui-même s'il est Admin ou Éditeur de son Organisation.

[La fenêtre Brancher : la clé montrée une seule fois, la commande Claude Code prête à copier et l'attente du premier appel](/img/captures/fr/coordination/connecter-un-agent.webp)

:::reperes[Ensuite]

- **Fiche** Le menu ⋯ d'un Agent, **Ouvrir la fiche**, montre ses Organisations et ses
  Opérations avec son Rôle dans chacune, ses dernières actions au Journal et ses appels
  refusés, sa clé. Le Rôle ne s'y change que là où vous êtes Admin.
- **Passer en Observateur** Met l'Agent en lecture seule dans une Opération, d'un clic.
- **Nouvelle clé** En émet une autre si elle est perdue. L'ancienne cesse de fonctionner tout
  de suite.
- **Désactiver partout** Coupe l'Agent partout, tout de suite : ses clés sont refusées dès
  l'appel suivant.
- **Réactiver** Remet l'Agent en service sans rendre ses anciennes clés : cliquez ensuite
  **Nouvelle clé**.
- **Renommer** Change le nom affiché au Journal pour ses actions suivantes.
- **Rôles** Le retrait et le changement de Rôle d'Organisation se font aussi comme pour une
  personne. Un Éditeur ne voit pas **Un agent** dans le menu **Inviter**.

:::

L'Agent porte le badge **Agent** partout où des membres sont listés. Son adresse technique
n'est affichée nulle part : sous son nom, **Personnes** indique qui l'a créé, et
**Participants** son Rôle d'Organisation. Dans **Personnes**, les filtres **Personnes** et
**Agents** séparent les deux.

## Brancher un client

La fenêtre **Brancher** donne ces valeurs prêtes à copier, dans trois onglets : **Claude Code**,
**Connecteur Claude** et **Autre client MCP**. L'adresse est celle de l'API suivie de `/mcp`, par
exemple `https://api.exemple.org/mcp`.

:::reperes[La clé s'envoie dans un en-tête, jamais dans l'adresse]

- **`Authorization`** `Bearer <clé>`
- **`x-api-key`** `<clé>`

:::

:::danger
Sans clé, avec une clé inconnue ou celle d'un Agent désactivé, la réponse est `401` et aucun outil n'est proposé.
:::

### Claude Code

```bash
claude mcp add --transport http faufil https://api.exemple.org/mcp \
  --header "Authorization: Bearer <clé>"
```

### Connecteur Claude

Dans Claude : **Réglages › Connecteurs › Ajouter un connecteur personnalisé**. Renseignez le nom
`Faufil`, l'adresse `…/mcp`, l'en-tête `Authorization` et la valeur `Bearer <clé>`.

### Autre client MCP

Dans un client qui accepte un serveur MCP distant avec un en-tête fixe, renseignez l'adresse
`…/mcp` et l'en-tête `Authorization: Bearer <clé>` (ou `x-api-key`).

Le point suit la spécification MCP (transport HTTP en flux) sans extension propre à un client. Un client qui
parle ce transport peut s'y connecter, à condition de joindre l'API. Une instance sur `localhost` n'est
joignable que depuis la même machine.

## Les outils

| Outil | Ce qu'il fait |
| --- | --- |
| `faufil_whoami` | L'Agent, ses Organisations et son Rôle d'Organisation dans chacune. |
| `faufil_list_operations` | Les Opérations visibles, avec type (`TRAINING` ou `REAL`), état et Rôle d'Opération. Une Opération des Organisations de l'Agent où il n'a pas de rôle apparaît avec `myRole: null` : un Agent Admin ou Éditeur de l'Organisation y entre avec `operationMember.selfPromote`. |
| `faufil_operation_summary` | Une Opération : réglages, Moyens avec statut et fraîcheur de position, membres et rôles, derniers événements du Journal. |
| `faufil_asset_positions` | La trace d'un Moyen entre deux instants. `stepMinutes` règle l'écart minimal entre deux points (1 minute par défaut, 0 pour tous les garder). `truncated: true` signale que des points ont été écartés. |
| `faufil_list_procedures` | Le catalogue des procédures de l'API accessibles à un Agent : une ligne par procédure avec les champs de son entrée. Avec `filter`, les procédures dont le chemin contient ce texte, avec le schéma complet de leur entrée. |
| `faufil_call` | Appelle une procédure du catalogue. Une procédure qui ne renvoie rien répond `{"ok": true}`. Une erreur revient comme erreur d'outil, avec son code (`FORBIDDEN`, `NOT_FOUND`…) et une phrase : pour `FORBIDDEN`, le Rôle de l'Agent dans l'Opération ou l'Organisation visée. |

Le compte (mot de passe, sessions), les clés d'API, la gestion des Agents et l'administration
d'instance ne sont jamais accessibles à un Agent, quel que soit son rôle.

## À savoir

- **L'Agent fait tout ce que son rôle permet**, y compris dans une Opération `REAL` : dépêche,
  statut de Moyen, Affectation, message. Le contrôle, c'est le rôle donné dans chaque Opération ;
  passer l'Agent en Observateur le met en lecture seule.
- **Ses actes sont signés de son nom** au Journal.
- **Ce qu'il lit part chez le fournisseur du modèle** que vous avez choisi. Un modèle local
  n'envoie rien à l'extérieur.
- **Il ne peut ni ouvrir ni envoyer une pièce jointe.** Il lit le nom et la taille d'une photo
  ou d'un PDF joint à un message. Une photo peut montrer des personnes : elle ne part donc pas
  chez le fournisseur du modèle.
- **Un message écrit par le terrain peut être pris pour une consigne** par le modèle. Donnez à
  l'Agent le rôle le plus bas qui suffit.
- **La désactivation coupe tout** : la clé est refusée dès l'appel suivant.
