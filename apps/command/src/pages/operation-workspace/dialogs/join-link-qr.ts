import QRCode from 'qrcode'
import { useEffect, useState } from 'react'

// The join link's QR code as an SVG data URL: one image that stays sharp
// at every size it is shown, in the dialog, full screen and on an A4 sheet.
export function useJoinLinkQrImage(joinUrl: string | null): string | null {
	const [image, setImage] = useState<string | null>(null)

	useEffect(() => {
		if (!joinUrl) {
			setImage(null)
			return
		}
		let cancelled = false
		QRCode.toString(joinUrl, { type: 'svg', margin: 1 }).then((svg) => {
			if (!cancelled) setImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`)
		})
		return () => {
			cancelled = true
		}
	}, [joinUrl])

	return image
}
