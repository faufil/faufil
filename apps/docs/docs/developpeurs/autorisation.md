---
title: Autorisation
icon: log-in
description: Obtenir, renouveler et rendre un jeton d'accès.
share_description: "Le parcours OAuth 2.1 de Faufil, avec PKCE : accord dans le navigateur, jetons, renouvellement et retrait."
---

# Autorisation

Une application obtient ses jetons par OAuth 2.1, avec un code d'autorisation et PKCE. La personne
se connecte et donne son accord dans son navigateur : l'application ne voit jamais son mot de
passe. Les adresses ci-dessous suivent celle de l'API, par exemple
`https://api.faufil.app/api/auth/oauth2/token`.

## Le parcours

1. **Préparez un secret pour cette connexion.**\
   Tirez au hasard un `code_verifier` (32 octets en base64url suffisent). Son empreinte SHA-256,
   en base64url, est le `code_challenge`. Tirez aussi un `state`.
2. **Ouvrez la page d'autorisation dans le navigateur.**\
   `GET /api/auth/oauth2/authorize` avec `response_type=code`, `client_id`, `redirect_uri`,
   `scope` (les permissions, séparées par des espaces), `state`, `code_challenge` et
   `code_challenge_method=S256`. Sans PKCE, la demande est refusée.
3. **La personne se connecte et répond.**\
   Elle se connecte à l'App Coordination, avec son code de double authentification si elle en a
   un, puis lit le nom de l'application et les permissions demandées. **Autoriser** renvoie un
   code, **Refuser** renvoie `error=access_denied`. La demande vaut 10 minutes.
4. **Le navigateur revient à l'adresse de retour.**\
   Il porte `code` et `state`. Vérifiez que `state` est celui de l'étape 1.
5. **Échangez le code contre les jetons.**\
   `POST /api/auth/oauth2/token`, en `application/x-www-form-urlencoded`, avec
   `grant_type=authorization_code`, `code`, `redirect_uri`, `code_verifier` et `client_id`. Un
   site web s'identifie en plus avec son secret, en HTTP Basic (`client_id:secret`). Un code ne
   sert qu'une fois.

La réponse :

```json
{
	"access_token": "fat_…",
	"token_type": "Bearer",
	"expires_in": 3600,
	"refresh_token": "frt_…",
	"scope": "operations:read offline_access"
}
```

Chaque appel à `/v1` porte ensuite `Authorization: Bearer <access_token>`. Les jetons sont opaques :
ne cherchez pas à les lire.

## Durée et renouvellement

- **Le jeton d'accès** dure une heure.
- **Le jeton de renouvellement** n'est donné que si `scope` contient `offline_access`. Il reste
  valable 90 jours sans servir. Sans lui, l'accès s'arrête quand la personne se déconnecte du
  navigateur où elle l'a donné.
- **Renouveler** : `POST /api/auth/oauth2/token` avec `grant_type=refresh_token`,
  `refresh_token` et `client_id` (et le secret pour un site web). La réponse donne un nouveau
  jeton de renouvellement : gardez-le à la place de l'ancien.
- **L'accord est redemandé** à chaque nouvelle connexion d'un logiciel installé : un autre
  programme du poste pourrait se faire passer pour lui.

## Retrait

L'accès prend fin, et les jetons sont refusés dès l'appel suivant, quand :

- la personne retire l'accès depuis son profil (voir
  [Applications autorisées](/app-coordination/applications-autorisees)) ;
- elle change ou réinitialise son mot de passe, ou se déconnecte de tous ses appareils ;
- l'application rend elle-même son jeton de renouvellement : `POST /api/auth/oauth2/revoke` avec
  `token`, `token_type_hint=refresh_token` et `client_id`. Ses jetons d'accès tombent avec lui.

Tant que le Gestionnaire d'instance garde l'application désactivée, ses jetons sont refusés. La
réactiver les rend valables de nouveau.

Un jeton refusé donne `401`. L'application recommence alors le parcours depuis l'étape 1.

## Limites et problèmes fréquents

- **`invalid_redirect`** L'adresse de retour n'est pas l'une de celles déclarées. Pour un logiciel
  installé, seul le port peut changer.
- **`invalid_scope`** Une permission demandée n'est pas déclarée pour l'application, ou n'existe
  pas.
- **`invalid_grant`** Le code a déjà servi, a expiré, ou le `code_verifier` ne correspond pas.
- **Un Agent ou le compte d'un lien public** ne peut rien autoriser : il faut une personne.
