---
title: Example
icon: monitor
description: A script that signs in and lists the Operations.
share_description: "A complete Node.js script, with no dependency, that signs in to Faufil and lists the Operations."
---

# Example

This script signs in to Faufil in the browser, then shows the person's Operations. It needs
Node.js 20 or later, and nothing else.

## Run it {#le-lancer}

1. **Have the application declared.**\
   As **Installed software**, with the return address `http://127.0.0.1/callback` and the
   permission `operations:read`. See [Get started](/developpeurs/demarrer#faire-déclarer-lapplication).
2. **Run the script** with the API address and the id you received:\
   `FAUFIL_API=https://api.faufil.app FAUFIL_CLIENT_ID=<id> node list-operations.mjs`
3. **Open the address shown**, sign in and click **Allow**.

The script then shows each Operation, with its status and the person's Role:

```text
Durance Bridge exercise (PREPARING, ADMIN)
Ridge Trail (ACTIVE, EDITOR)
```

## The script {#le-script}

It is also [in the repository](https://github.com/faufil/faufil/tree/main/examples/api-client), on GitHub.

```js file=examples/api-client/list-operations.mjs
```
