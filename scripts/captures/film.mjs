// Filme une page image par image : l'horloge de la page avance d'une image, puis une image est prise.
// La vidéo est donc fluide quelle que soit la vitesse de la machine.
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { settle } from './pw.mjs'

/** Images par seconde. 24 comme les vidéos livrées, FPS=6 pour un essai rapide des gestes. */
export const FPS = Number(process.env.FPS ?? 24)
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)

export class Film {
	constructor(page, file) { this.page = page; this.file = file; this.n = 0; this.x = 760; this.y = 470; this.each = [] }

	/** À appeler une fois la page chargée : fige l'horloge et montre le curseur. */
	async start() {
		mkdirSync(this.file.replace(/[^/]*$/, ''), { recursive: true })
		await settle(this.page, 4000)
		await this.page.evaluate(() => {
			const c = document.createElement('div')
			c.id = 'curseur'
			c.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2l15 11.5-6.6.9 3.8 7-2.9 1.5-3.7-7.1L4 20.5z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg><i></i>'
			c.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;filter:drop-shadow(0 2px 3px #0005)'
			c.querySelector('i').style.cssText = 'position:absolute;left:5px;top:3px;width:44px;height:44px;margin:-22px;border-radius:50%;background:#37730055;border:2px solid #377300;opacity:0'
			document.documentElement.append(c)
		})
		await this.page.clock.pauseAt(new Date(Date.now() + 500))
		this.ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2:in_range=pc:out_range=tv,format=yuv420p', '-movflags', '+faststart', this.file], { stdio: ['pipe', 'inherit', 'inherit'] })
		await this.cursor()
	}
	cursor(ripple = 0) {
		return this.page.evaluate(([x, y, r]) => {
			const c = document.getElementById('curseur')
			if (!c) return
			// Une fenêtre modale passe au-dessus de tout le reste : le curseur la suit.
			c.style.transform = `translate(${x - 5}px,${y - 3}px)`
			const i = c.querySelector('i')
			i.style.opacity = r ? 1 - r : 0
			i.style.transform = `scale(${0.3 + r * 0.9})`
		}, [this.x, this.y, ripple])
	}
	async frame() {
		await this.page.clock.runFor(1000 / FPS)
		for (const f of this.each) await f(this.n / FPS)
		const img = await this.page.screenshot({ type: 'jpeg', quality: 93 })
		if (!this.ff.stdin.write(img)) await new Promise((r) => this.ff.stdin.once('drain', r))
		this.n++
	}
	async hold(s) { for (let i = 0; i < s * FPS; i++) await this.frame() }
	async move(x, y, s) {
		const [x0, y0] = [this.x, this.y], d = Math.hypot(x - x0, y - y0)
		const n = Math.max(6, Math.round((s ?? Math.min(1.1, 0.35 + d / 1100)) * FPS))
		for (let i = 1; i <= n; i++) {
			const t = ease(i / n)
			this.x = x0 + (x - x0) * t; this.y = y0 + (y - y0) * t - Math.sin(Math.PI * t) * d * 0.04
			await this.page.mouse.move(this.x, this.y); await this.cursor(); await this.frame()
		}
	}
	async to(target, s) {
		if (Array.isArray(target)) return this.move(...target, s)
		await target.waitFor({ state: 'visible' })
		await target.scrollIntoViewIfNeeded()
		const b = await target.boundingBox()
		await this.move(b.x + Math.min(b.width / 2, 220), b.y + b.height / 2, s)
	}
	async click(target, after = 0.7) {
		await this.to(target)
		await this.hold(0.12)
		await this.page.mouse.down(); await this.cursor(0.05); await this.frame(); await this.page.mouse.up()
		for (let i = 1; i <= 10; i++) { await this.cursor(i / 10); await this.frame() }
		await this.cursor(); await this.hold(after)
	}
	async type(text, perChar = 0.045) {
		let due = 0
		for (const ch of text) { await this.page.keyboard.insertText(ch); due += perChar * FPS; while (due >= 1) { await this.frame(); due-- } }
	}
	/** Laisse le réseau finir (tuiles, serveur) sans que le temps passe dans la vidéo. */
	async wait(ms = 1200) { for (let i = 0; i < 3; i++) { await this.page.clock.runFor(1); await this.page.waitForTimeout(ms / 3) } }
	/** Liste déroulante du système : elle ne s'affiche pas à l'image, on montre donc seulement le choix fait. */
	async select(target, option, after = 0.7) { await this.to(target); await this.hold(0.3); await target.selectOption(option); await this.hold(after) }
	async wheel(dy, s = 0.8) { const n = Math.round(s * FPS); let done = 0; for (let i = 1; i <= n; i++) { const t = ease(i / n) * dy; await this.page.mouse.wheel(0, t - done); done = t; await this.frame() } }
	/** Fait glisser la souris, bouton appuyé. */
	async drag(from, to, s = 1) { await this.move(...from); await this.page.mouse.down(); await this.move(...to, s); await this.page.mouse.up() }
	async end() {
		this.ff.stdin.end()
		await new Promise((r) => this.ff.on('close', r))
		await this.page.context().close()
		return this.n / FPS
	}
}
