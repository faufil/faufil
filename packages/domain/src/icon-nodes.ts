import type { IconName } from './icon'
import extraIconNodes from './icon-nodes/extra-icon-nodes.json'

// The icons of ICON_NAMES that Lucide doesn't ship. 29 are copied
// from Tabler Icons (MIT, see icon-nodes/LICENSE-tabler.txt), 15 were drawn for
// this project. Same 24 grid and 2 stroke as Lucide, so they sit next to Lucide
// glyphs without looking foreign.
//
// Written once, in Lucide's `iconNode` shape (`[tag, attributes]` pairs), and
// read by three consumers: both apps turn each into a component with their
// own `createLucideIcon`, and apps/field/scripts/generate-marker-icon-sprites.mjs
// reads the JSON file directly to draw the map sprites. The JSON file (not a
// TS literal) is what lets that plain Node script read it without a TS
// toolchain.
export type IconNodeElement = [tag: 'path' | 'circle', attributes: Record<string, string>]
export type IconNode = IconNodeElement[]

// The constraint fails to compile if the JSON file holds a key that isn't an
// IconName.
type IconNameSubset<Names extends IconName> = Names
export type ExtraIconName = IconNameSubset<keyof typeof extraIconNodes>

// A JSON import types each tag as `string`: icon.test.ts checks every tag is
// one of IconNodeElement's. Each element gets the `key` Lucide's own nodes
// carry: both apps render a node as a list of React children.
export const EXTRA_ICON_NODES = Object.fromEntries(
	Object.entries(extraIconNodes).map(([name, node]): [string, IconNode] => [
		name,
		(node as IconNode).map(([tag, attributes], index) => [
			tag,
			{ ...attributes, key: `${name}-${index}` },
		]),
	]),
) as Record<ExtraIconName, IconNode>
