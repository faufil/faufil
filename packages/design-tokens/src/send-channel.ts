// The color of each way a phone sends to Faufil, behind a white icon, the same in both
// themes. Red, orange and green stay for the state of a send, so none of these is close to them.
export const sendChannelColors = {
	wifi: '#1558b0',
	cellular: '#00696b',
	sms: '#57504b',
	beacon: '#a62572',
	satellite: '#6b3fb8',
} as const

export type SendChannelColor = keyof typeof sendChannelColors
