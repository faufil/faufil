import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DOCS_ROOT } from './served-urls'

export const NGINX_CONF = readFileSync(join(DOCS_ROOT, 'nginx.conf'), 'utf8')

/** `location ~ <regex> { [absolute_redirect off;] return 301 <target>; }` blocks of `nginx.conf`, in file order. */
export const NGINX_REDIRECTS = [
	...NGINX_CONF.matchAll(
		/location ~ (\S+) \{\s*(?:absolute_redirect off;\s*)?return 301 (\S+);\s*\}/g,
	),
].map(([, pattern, target]) => ({ pattern: new RegExp(pattern), target }))

/** Where nginx sends `url` (query string left out), or `url` itself when it serves it. */
export function resolveNginxRedirect(url: string): string {
	const redirect = NGINX_REDIRECTS.find(({ pattern }) => pattern.test(url))
	if (!redirect) return url
	const groups = url.match(redirect.pattern) ?? []
	return redirect.target
		.replace('$is_args$args', '')
		.replace(/\$(\d)/g, (_, i: string) => groups[Number(i)] ?? '')
}
