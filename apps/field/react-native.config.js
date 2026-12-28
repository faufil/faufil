module.exports = {
	assets: ['./assets/fonts'],
	// Firebase serves Android only (FCM, managed tier). iOS push goes to
	// APNs directly, so the Firebase pods are kept out of the iOS build.
	dependencies: {
		'@react-native-firebase/app': { platforms: { ios: null } },
		'@react-native-firebase/messaging': { platforms: { ios: null } },
	},
}
