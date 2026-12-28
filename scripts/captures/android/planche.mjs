// Planche d'aperçu : node planche.mjs <image de sortie> <colonnes> <largeur> <images…>
import { createRequire } from 'node:module'
import { basename, join } from 'node:path'
const sharp = createRequire(join(process.env.REPO, 'apps/api/package.json'))('sharp')
const [out, cols, w, ...files] = process.argv.slice(2), C = Math.min(+cols, files.length), W = +w, P = 24, L = 40
const m = await sharp(files[0]).metadata(), H = Math.round((W * m.height) / m.width)
const parts = await Promise.all(files.map(async (f, i) => {
	const left = P + (i % C) * (W + P), top = P + Math.floor(i / C) * (H + P + L)
	const nom = Buffer.from(`<svg width="${W}" height="${L}"><text x="0" y="26" font-family="Helvetica" font-size="20" fill="#222">${basename(f, '.png')}</text></svg>`)
	return [{ input: await sharp(f).resize(W, H, { fit: 'fill' }).toBuffer(), left, top }, { input: nom, left, top: top + H + 4 }]
}))
await sharp({ create: { width: C * (W + P) + P, height: Math.ceil(files.length / C) * (H + P + L) + P, channels: 3, background: '#f4f1ec' } }).composite(parts.flat()).png().toFile(out)
