// Shared map-control geometry. `MAP_CONTROL_SIZE_PX` is the diameter of the
// round top-corner map controls: the Calques (settings) and Navigation buttons in
// MapScreen, and the collapsed search magnifier in MapSearchBar. It lives here rather
// than in MapScreen because MapScreen already imports MapSearchBar — importing the
// constant the other way would create a cycle. One definition is what guarantees the
// two circles stay the same size on the next adjustment.
// Was 32, below both platform minimums (44pt/48dp) and out of step with
// `centerOnMeFab`'s own 48px a few lines away in the same style sheet, on an app
// whose documented usage is gloved, outdoor, one-handed. 48 matches the FAB
// exactly rather than establishing a third value.
export const MAP_CONTROL_SIZE_PX = 48
