# Vendored packages

## xlsx-0.20.3.tgz

SheetJS Community Edition 0.20.3, the archive as published by its author, unmodified.

- Source: https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz
- SHA-256: `8dc73fc3b00203e72d176e85b50938627c7b086e607c682e8d3c22c02bb99fe8`
- License: Apache 2.0 (`package/LICENSE` inside the archive)
- Downloaded: 2026-12-26

npm only has 0.18.5, which has two known flaws when reading a file (CVE-2023-30533,
CVE-2024-22363). The fixed releases are published on the author's site only.

The archive is kept here, and `apps/command/package.json` points to it with `file:`, so
the lockfile records its integrity hash and no build depends on the author's site.

To check the file:

```sh
shasum -a 256 apps/command/vendor/xlsx-0.20.3.tgz
```

To update: download the new archive from `https://cdn.sheetjs.com/`, replace this file,
update the version in `apps/command/package.json`, run `pnpm install`, and update the
source and SHA-256 above.
