import { displayFamilyNotification } from '.'

// « SOS levé », on the person's phone: an Information, under the key the push
// uses, so it replaces rather than stacks.
export async function displaySosLiftedNotification(
	id: string,
	title: string,
	body: string,
): Promise<void> {
	await displayFamilyNotification({
		id,
		family: 'information',
		title,
		body,
		data: { target: 'Me' },
	})
}
