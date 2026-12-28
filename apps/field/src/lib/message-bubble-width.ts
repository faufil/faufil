import { spacing } from '../theme'

// The mockup's own bubble-width rule (78% of screen width),
// made deterministic. `MessageBubbleGroup`'s old `maxWidth: '78%'` resolved
// against the bubble's *direct parent* — an unstyled `<View>` sized by its
// widest child. A percentage-sized child never contributes to that sizing
// pass (Yoga avoids the circular dependency), so the widest child was always
// the short footer text below the bubble, never the bubble itself: the cap
// ended up smaller than a single word. A points value breaks the
// circularity outright — the cap no longer needs the parent's size to
// already be known — so this is a plain function of the screen width instead
// of a style percentage.
//
// The canonical avatar size (the design's 30px "gouttière"), exported so
// `MessageBubbleGroup`'s `Avatar` reuses this value rather than the two
// re-declaring it separately.
export const AVATAR_GUTTER_WIDTH_PX = 30
// groupRow's own `gap` (spacing[2]) between the avatar gutter and the group
// column.
const AVATAR_GUTTER_GAP_PX = spacing[2]
const BUBBLE_WIDTH_RATIO = 0.78

// `hasAvatarGutter` exists so a caller with no avatar column at all (nothing
// in this app today, but nothing ties this function to `MessageBubbleGroup`
// either) gets the wider, uncapped-by-a-gutter-it-doesn't-have value.
// `MessageBubbleGroup` itself always passes `true` for both sides of a
// conversation, self included: the acceptance bar is a sent and a received
// bubble of the *same text* rendering at the *same width*, beyond being capped
// alike while both stay short of it — passing `!isSelf` here would give self
// bubbles a wider cap than received ones, so a message landing between the
// two caps would wrap on one side and not the other for identical text.
export function computeMaxBubbleWidth(screenWidth: number, hasAvatarGutter: boolean): number {
	const target = Math.round(screenWidth * BUBBLE_WIDTH_RATIO)
	const reserved = hasAvatarGutter ? AVATAR_GUTTER_WIDTH_PX + AVATAR_GUTTER_GAP_PX : 0
	return target - reserved
}
