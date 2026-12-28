// Remplit la galerie de contrôle : node galerie.mjs <index.html> <titre=dossier servi=dossier local> …
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
const [f, ...g] = process.argv.slice(2)
const html = g.map((x) => { const [t, u, d] = x.split('='); return `<h2>${t}</h2><section>${readdirSync(d).filter((n) => /^\d.*\.png$/.test(n)).sort().map((n) => `<figure><a href="${u}/${n}"><img loading="lazy" src="${u}/${n}" alt="${n}"></a><figcaption>${n}</figcaption></figure>`).join('')}</section>` }).join('\n')
writeFileSync(f, readFileSync(f, 'utf8').replace(/(<\/h1>\n)[\s\S]*(<\/body>)/, `$1${html}$2`))
