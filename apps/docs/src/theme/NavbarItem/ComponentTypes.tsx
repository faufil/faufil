import DocModeSwitch from '@site/src/components/DocModeSwitch'
import ComponentTypes from '@theme-original/NavbarItem/ComponentTypes'

// Un type d'élément de barre du haut en plus : le choix « Cloud | Auto-hébergement »
// (`custom-docMode` dans docusaurus.config.ts).
export default {
	...ComponentTypes,
	'custom-docMode': DocModeSwitch,
}
