import { DocCards, DocProblem, DocProblems, DocTerms } from './DocBlocks'
import DocMedia from './DocMedia'
import { GESTURE_COMPONENTS } from './Gestures'
import { DocTitle, HomeSearch, Journey, Journeys, Shortcut, Shortcuts } from './Home'
import { JourneyTab, JourneyTabs } from './JourneyTabs'
import { DocPastille } from './PastilleBadge'
import { DocBlock, HomeSections, SectionPages } from './SectionBlocks'
import { SectionTitle, SubsectionTitle } from './SectionHeadings'
import { TrackerBadge, TrackerCatalog } from './Trackers'
import { HomeVideo, HomeVideos, VideoJump, VideoJumps, VideoList } from './Videos'

/**
 * Composants ajoutés à ceux de MDX : modèle de page et blocs de `src/remark` (médias,
 * encadrés, repliables, gestes), accueil, rubriques, Premiers pas, vidéos, catalogue des trackers, pastilles dans le texte. */
export const PAGE_COMPONENTS = {
	h1: DocTitle,
	h2: SectionTitle,
	h3: SubsectionTitle,
	DocPastille,
	DocMedia,
	...GESTURE_COMPONENTS,
	DocProblems,
	DocProblem,
	DocCards,
	DocTerms,
	DocBlock,
	SectionPages,
	HomeSearch,
	HomeSections,
	HomeVideo,
	HomeVideos,
	Journey,
	Journeys,
	JourneyTab,
	JourneyTabs,
	Shortcut,
	Shortcuts,
	TrackerBadge,
	TrackerCatalog,
	VideoJump,
	VideoJumps,
	VideoList,
}
