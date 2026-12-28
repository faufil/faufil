// Retire la couche de transparence des PNG, sur place : node opaque.mjs <images…>
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
const sharp = createRequire(join(process.env.REPO, 'apps/api/package.json'))('sharp')
for (const f of process.argv.slice(2)) writeFileSync(f, await sharp(readFileSync(f)).removeAlpha().png({ compressionLevel: 9 }).toBuffer())
