---
title: Get started with the API
icon: play
description: What an application can do, and its first call.
share_description: "Connect an application to Faufil: have it declared on an instance, then call the /v1 API."
---

# Get started with the API

An outside application reads and writes Faufil data for a person, with their consent. It goes
through the `/v1` API, over HTTP and JSON. The QGIS plugin works this way.

## What an application can do {#ce-quune-application-peut-faire}

- Read the Operations the person belongs to.
- Read layers, their objects and their sources. Create, change and delete a layer or an object,
  and import a file into a layer.
- Read the last position of each Asset, and the Trail of an Asset between two dates.
- Read POIs, Zones and their types.

It never has more rights than the person. It only has the
[permissions](/developpeurs/permissions) the person accepted, and every call goes through the
person's Role in the Operation: an Observer does not change a layer, even with `layers:write`.
What the application writes is signed with the person's name in the Log.

## Have the application declared {#faire-déclarer-lapplication}

An instance only knows the applications its Instance Manager declared, in the
[Instance Administration](/app-coordination/administration-instance), **Applications** page.
Give them:

- **The application's name**, shown to the person when they give consent.
- **Its type.** An **Installed software** runs on the person's computer (a script, a program, a
  plugin) and has no secret. A **Website** runs on a server, which keeps a secret.
- **Its return addresses**, where the browser comes back after consent. For installed software,
  `http://127.0.0.1/callback` accepts any port of the computer. For a website, an `https://`
  address.
- **The permissions** it may ask for.

The Instance Manager gives you back the application's id (`client_id`) and, for a website, its
secret. The secret is shown only once.

## First call {#premier-appel}

Once [authorization](/developpeurs/autorisation) is done, the application has an access token.
`GET /v1/me` tells who it belongs to and what it allows. The API is at the instance's API
address: `https://api.faufil.app` on Faufil, `https://api.your-domain` on a self-hosted instance.

```bash
curl -H "Authorization: Bearer $FAUFIL_TOKEN" https://api.faufil.app/v1/me
```

```json
{
	"user": {
		"id": "01a2b3c4-0000-7000-8000-000000000001",
		"name": "Camille Morel",
		"email": "camille.morel@secours-du-val.example"
	},
	"applicationId": "01a2b3c4-0000-7000-8000-0000000000aa",
	"permissions": ["operations:read", "layers:read"]
}
```

The [example](/developpeurs/exemple) goes the whole way, from sign-in to the list of Operations.
