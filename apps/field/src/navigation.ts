export type RootStackParamList = {
	Login: undefined
	// email-collection step of the forgot-password flow. Carries
	// the email already typed on Login along, so it can pre-fill this screen's
	// own field instead of asking again.
	ForgotPassword: { email?: string } | undefined
	// Reached only via the `https://field.faufil.org/reset-password?token=...` link
	// (useResetPasswordDeepLink.ts). The token itself travels as a prop from
	// RootNavigator (App.tsx), not a route param — same reasoning as the
	// pre-existing `magicLinkError` prop on Login: RootNavigator swaps this
	// screen in reactively once the deep link fires, no navigation.navigate
	// call needed to reach it.
	ResetPassword: undefined
	// Reached via the `faufil://join?id=...` / `https://.../join?id=...`
	// deep link (useOperationJoinLinkDeepLink.ts), same "id travels as a prop, not a
	// route param" reasoning as ResetPassword above — RootNavigator swaps this screen
	// in reactively as soon as the deep link fires, whether the session already
	// existed or was only just established (login happens first if needed).
	JoinOperation: undefined
	// Replaces Login when a Join Link deep link is pending and there's no
	// session yet: passwordless account creation. Same "swapped in reactively by
	// RootNavigator, id travels as a prop" pattern as JoinOperation above.
	JoinCreateAccount: undefined
	OperationPicker: undefined
	Main: { operationId: string }
}

// 4-tab shell — Carte/Moi/Messages/Plus, in that order. "Team" is no
// longer a distinct tab destination: its content is slated to move into "Me"
// (per an earlier design exploration), but that content merge is
// a separate follow-up ticket — this shell just drops the destination.
// "Me" carries AssetScreen unchanged for now (was "MyAsset"); "More" carries
// ProfileScreen unchanged (was "Profile") — renamed to match its new public
// tab label ("Plus"/"More"), a later ticket adds the language switcher there.
export type MainTabParamList = {
	Map: undefined
	Me: undefined
	Messages: undefined
	// Only mounted for an Admin/Éditeur or a Responsable d'alerte.
	Alerts: undefined
	More: undefined
}
