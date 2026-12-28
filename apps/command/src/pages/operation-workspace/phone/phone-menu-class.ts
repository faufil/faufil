// A « ⋯ » menu on a phone: wide enough that an entry fits on one line, and
// each entry a row a finger can hit. Written out whole: Tailwind only sees literal class names.
export const PHONE_MENU_CLASS = [
	'w-72',
	'[&_[data-slot=dropdown-menu-item]]:min-h-11 [&_[data-slot=dropdown-menu-item]]:text-base',
	'[&_[data-slot=dropdown-menu-sub-trigger]]:min-h-11 [&_[data-slot=dropdown-menu-sub-trigger]]:text-base',
].join(' ')
