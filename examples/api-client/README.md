# Faufil API client example

`list-operations.mjs` signs in to Faufil in the browser (OAuth 2.1, authorization code with
PKCE), then lists the Operations of the person who accepted. Node.js 20 or later, no dependency.

1. Have the application declared on your instance (Instance Administration, Applications) as
   **Installed software**, with the return address `http://127.0.0.1/callback` and the
   permission `operations:read`.
2. Run it with your API address and the client id you received:

   ```bash
   FAUFIL_API=https://api.faufil.app FAUFIL_CLIENT_ID=<client id> node list-operations.mjs
   ```

3. Open the address it prints, sign in and click **Allow**.

The developer documentation, at docs.faufil.org/en/developpeurs, explains each step. This script
is the one shown there, and the API's test suite runs it on every change.
