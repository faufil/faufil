---
title: Règles de l'API
icon: scroll-text
description: Limite d'appels, erreurs et stabilité de /v1.
share_description: "Les règles de l'API Faufil /v1 : 120 appels par minute, format des erreurs, ce qui ne change pas."
---

# Règles de l'API

## Limite d'appels

120 appels par minute et par jeton d'accès. Au-delà, l'API répond `429` avec un en-tête
`Retry-After`, en secondes : attendez ce délai avant de rappeler.

## Erreurs

Une erreur est un objet JSON `{ "code": "…", "message": "…" }`, jamais une trace du serveur.
Un refus de l'import de fichier ajoute `reason`, qui en dit la cause.

:::reperes

- **`400`** `BAD_REQUEST` : un paramètre ou un champ manque ou ne convient pas. Le message nomme
  le champ.
- **`401`** `UNAUTHORIZED` : pas de jeton, ou un jeton expiré ou retiré.
- **`403`** `FORBIDDEN` : la permission manque, ou le Rôle de la personne dans l'Opération ne
  le permet pas.
- **`404`** `NOT_FOUND` : le calque ou l'objet n'est pas dans cette Opération.
- **`413`** Le fichier envoyé est trop gros.
- **`422`** Le fichier envoyé ne se lit pas.
- **`429`** `TOO_MANY_REQUESTS` : trop d'appels avec ce jeton.
- **`500`** `INTERNAL_SERVER_ERROR` : une erreur du serveur. Réessayez plus tard.

:::

## Formats

- Les dates sont des chaînes ISO 8601 en UTC : `2026-12-24T09:30:00.000Z`.
- Chaque liste est rangée dans un champ nommé, comme `{ "operations": [...] }`.
- L'API accepte les appels de n'importe quel site web, sans cookie : seul le jeton compte.

## Ce que « stable » veut dire

Dans `/v1`, une route ou un champ peut s'ajouter. Rien n'est retiré, et rien ne change de sens.
Une application doit donc ignorer les champs qu'elle ne connaît pas. Un changement qui casserait
une application ouvrira `/v2`, à côté de `/v1`.
