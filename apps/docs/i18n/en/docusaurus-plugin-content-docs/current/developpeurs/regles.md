---
title: API rules
icon: scroll-text
description: Call limit, errors and stability of /v1.
share_description: "The rules of Faufil's /v1 API: 120 calls a minute, the error format, and what does not change."
---

# API rules

## Call limit {#limite-dappels}

120 calls a minute per access token. Beyond that, the API answers `429` with a `Retry-After`
header, in seconds: wait that long before calling again.

## Errors {#erreurs}

An error is a JSON object `{ "code": "…", "message": "…" }`, never a server trace. A refusal of a
file import adds `reason`, which tells the cause.

:::reperes

- **`400`** `BAD_REQUEST`: a parameter or field is missing or wrong. The message names the field.
- **`401`** `UNAUTHORIZED`: no token, or a token that expired or was withdrawn.
- **`403`** `FORBIDDEN`: the permission is missing, or the person's Role in the Operation does
  not allow it.
- **`404`** `NOT_FOUND`: the layer or object is not in this Operation.
- **`413`** The file sent is too large.
- **`422`** The file sent cannot be read.
- **`429`** `TOO_MANY_REQUESTS`: too many calls with this token.
- **`500`** `INTERNAL_SERVER_ERROR`: a server error. Try again later.

:::

## Formats {#formats}

- Dates are ISO 8601 strings in UTC: `2026-12-24T09:30:00.000Z`.
- Every list sits in a named field, like `{ "operations": [...] }`.
- The API accepts calls from any website, without cookies: only the token counts.

## What "stable" means {#ce-que--stable--veut-dire}

In `/v1`, a route or a field may be added. Nothing is removed, and nothing changes meaning. An
application should therefore ignore the fields it does not know. A change that would break an
application will open `/v2`, next to `/v1`.
