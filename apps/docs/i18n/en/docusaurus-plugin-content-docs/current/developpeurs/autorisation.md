---
title: Authorization
icon: log-in
description: Get, renew and give back an access token.
share_description: "Faufil's OAuth 2.1 flow with PKCE: consent in the browser, tokens, renewal and withdrawal."
---

# Authorization

An application gets its tokens through OAuth 2.1, with an authorization code and PKCE. The person
signs in and gives consent in their browser: the application never sees their password. The
addresses below follow the API's, for example `https://api.faufil.app/api/auth/oauth2/token`.

## The flow {#le-parcours}

1. **Prepare a secret for this sign-in.**\
   Draw a random `code_verifier` (32 bytes in base64url is enough). Its SHA-256 hash, in
   base64url, is the `code_challenge`. Draw a `state` too.
2. **Open the authorization page in the browser.**\
   `GET /api/auth/oauth2/authorize` with `response_type=code`, `client_id`, `redirect_uri`,
   `scope` (the permissions, separated by spaces), `state`, `code_challenge` and
   `code_challenge_method=S256`. Without PKCE, the request is refused.
3. **The person signs in and answers.**\
   They sign in to Faufil Coordination, with their two-factor code if they have one, then read the
   application's name and the permissions asked. **Allow** sends back a code, **Deny** sends back
   `error=access_denied`. The request is valid for 10 minutes.
4. **The browser comes back to the return address.**\
   It carries `code` and `state`. Check that `state` is the one from step 1.
5. **Exchange the code for the tokens.**\
   `POST /api/auth/oauth2/token`, as `application/x-www-form-urlencoded`, with
   `grant_type=authorization_code`, `code`, `redirect_uri`, `code_verifier` and `client_id`. A
   website also identifies itself with its secret, in HTTP Basic (`client_id:secret`). A code
   works only once.

The answer:

```json
{
	"access_token": "fat_…",
	"token_type": "Bearer",
	"expires_in": 3600,
	"refresh_token": "frt_…",
	"scope": "operations:read offline_access"
}
```

Every call to `/v1` then carries `Authorization: Bearer <access_token>`. Tokens are opaque: don't
try to read them.

## Lifetime and renewal {#durée-et-renouvellement}

- **The access token** lasts one hour.
- **The refresh token** is only given when `scope` contains `offline_access`. It stays valid for
  90 days without use. Without it, access ends when the person signs out of the browser where they
  gave it.
- **Renew**: `POST /api/auth/oauth2/token` with `grant_type=refresh_token`, `refresh_token` and
  `client_id` (and the secret for a website). The answer gives a new refresh token: keep it in
  place of the old one.
- **Consent is asked again** at each new sign-in of installed software: another program on the
  computer could pose as it.

## Withdrawal {#retrait}

Access ends, and the tokens are refused from the next call, when:

- the person removes the access from their profile (see
  [Authorized applications](/app-coordination/applications-autorisees));
- they change or reset their password, or sign out of all their devices;
- the application gives back its refresh token itself: `POST /api/auth/oauth2/revoke` with
  `token`, `token_type_hint=refresh_token` and `client_id`. Its access tokens go with it.

While the Instance Manager keeps the application disabled, its tokens are refused. Enabling it
again makes them valid again.

A refused token gives `401`. The application then starts the flow again from step 1.

## Limits and common problems {#limites-et-problèmes-fréquents}

- **`invalid_redirect`** The return address is not one of those declared. For installed software,
  only the port may change.
- **`invalid_scope`** A permission asked is not declared for the application, or does not exist.
- **`invalid_grant`** The code was already used, has expired, or the `code_verifier` does not
  match.
- **An Agent or a public link's account** cannot authorize anything: it takes a person.
