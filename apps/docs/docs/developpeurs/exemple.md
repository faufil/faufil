---
title: Exemple
icon: monitor
description: Un script qui se connecte et liste les Opérations.
share_description: "Un script Node.js complet, sans dépendance, qui se connecte à Faufil et liste les Opérations."
---

# Exemple

Ce script se connecte à Faufil dans le navigateur, puis affiche les Opérations de la personne. Il
demande Node.js 20 ou plus, et rien d'autre.

## Le lancer

1. **Faites déclarer l'application.**\
   Comme **Logiciel installé**, avec l'adresse de retour `http://127.0.0.1/callback` et la
   permission `operations:read`. Voir [Démarrer](/developpeurs/demarrer#faire-déclarer-lapplication).
2. **Lancez le script** avec l'adresse de l'API et l'identifiant reçu :\
   `FAUFIL_API=https://api.faufil.app FAUFIL_CLIENT_ID=<identifiant> node list-operations.mjs`
3. **Ouvrez l'adresse affichée**, connectez-vous et cliquez **Autoriser**.

Le script affiche alors chaque Opération, avec son statut et le Rôle de la personne :

```text
Exercice Pont de la Durance (PREPARING, ADMIN)
Trail des Crêtes (ACTIVE, EDITOR)
```

## Le script

Il est aussi [dans le dépôt](https://github.com/faufil/faufil/tree/main/examples/api-client), sur GitHub.

```js file=examples/api-client/list-operations.mjs
```
