// Génère la photo du fil Messages : un paysage de montagne calculé (relief par bruit), une fumée au loin. Aucune photo réelle.
import { createRequire } from 'node:module'
import { join } from 'node:path'
const sharp = createRequire(join(process.env.REPO, 'apps/api/package.json'))('sharp')
const W = 1600, H = 1200, px = new Float32Array(W * H * 3)
const h2 = (x, y) => { let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296 }
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v); return (h2(i, j) * (1 - s) + h2(i + 1, j) * s) * (1 - t) + (h2(i, j + 1) * (1 - s) + h2(i + 1, j + 1) * s) * t }
const fbm = (x, y, o, ridge) => { let a = 0.5, r = 0; for (let k = 0; k < o; k++) { let n = noise(x + k * 17, y - k * 9); if (ridge) n = 1 - Math.abs(2 * n - 1); r += a * n; a *= 0.5; x *= 2.03; y *= 2.03 } return r }
const height = (x, z, o = 8) => 2.9 * fbm(x * 0.13 + 4.2, z * 0.13 + 1.7, o, true) * Math.min(1, z / 14) + 0.5 * fbm(x * 0.7, z * 0.7, 4) - 0.7
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), cl = (v) => Math.max(0, Math.min(1, v))
const SKY = (y) => mix([0.42, 0.61, 0.83], [0.86, 0.9, 0.92], Math.pow(cl(y / 560), 0.8)), HAZE = [0.75, 0.83, 0.89], CAM = 2.15, F = 1150, HOR = 470
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const n = cl((fbm(x / 420, y / 130, 6) - 0.5) * 3.2) * cl(1.1 - y / 620); px.set(mix(SKY(y), [0.97, 0.97, 0.96], n * 0.85), (y * W + x) * 3) }
for (let x = 0; x < W; x++) {
	let top = H
	for (let z = 1.2; z < 46 && top > 0; z *= 1.0035) {
		const wx = ((x - W / 2) / F) * z, g = height(wx, z), sy = Math.max(0, Math.round(HOR + ((CAM - g) / z) * F))
		if (sy >= top) continue
		const e = 0.012 * z ** 0.6, dx = (height(wx + e, z) - g) / e, dz = (height(wx, z + e) - g) / e, l = Math.hypot(dx, dz, 1)
		const light = cl((-dx * -0.62 + dz * 0.18 + 0.72) / l) * 0.95 + 0.22, slope = 1 / l
		const tree = fbm(wx * 9, z * 9, 3), leaf = mix([0.1, 0.19, 0.08], [0.3, 0.38, 0.15], tree * 1.1), grass = mix([0.45, 0.48, 0.22], [0.6, 0.56, 0.32], tree), rock = mix([0.52, 0.5, 0.47], [0.76, 0.73, 0.68], tree)
		let c = mix(leaf, grass, cl((fbm(wx * 0.9, z * 0.9, 4) - 0.5) * 9)); c = mix(c, rock, cl((0.62 - slope) * 6 + (g - 1.7) * 1.4))
		c = mix(c.map((v) => v * light), HAZE, 1 - Math.exp(-z / 30))
		for (let y = sy; y < top; y++) px.set(c, (y * W + x) * 3)
		top = sy
	}
}
const fx = 1010, fy = 560
for (let y = 180; y < fy; y++) { const k = (fy - y) / 380, cx = fx + 150 * k ** 1.6 + 14 * (noise(y / 40, 3) - 0.5), w = 6 + 75 * k; for (let x = Math.floor(cx - w * 2); x < cx + w * 2; x++) { const a = Math.exp(-(((x - cx) / w) ** 2) * 1.6) * (0.35 + 0.9 * fbm(x / 38, y / 38 + 7, 4)) * 0.85 * (1 - k) ** 0.7, i = (y * W + x) * 3; px.set(mix([...px.subarray(i, i + 3)], [0.93, 0.93, 0.92], cl(a)), i) } }
const out = Buffer.alloc(W * H * 3); for (let i = 0; i < out.length; i++) out[i] = Math.round(255 * cl(px[i] + (Math.random() - 0.5) * 0.018))
await sharp(out, { raw: { width: W, height: H, channels: 3 } }).blur(0.7).jpeg({ quality: 88 }).toFile(process.argv[2])
