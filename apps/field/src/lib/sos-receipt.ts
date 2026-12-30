// When the server received the SOS, and who took it in hand: the panel's « SOS reçu à
// 15:04 » and « Claire Vernet s'en occupe », kept on the phone with the SOS (own-sos.ts).

export interface AlertReceiptFields {
	openedAt?: string | Date // A string once through JSON
	acknowledgedByName?: string | null
}

export interface SosReceipt {
	receivedAt?: number
	by?: string | null
}

export function receiptOf(alert: AlertReceiptFields): SosReceipt {
	const receivedAt = alert.openedAt ? new Date(alert.openedAt).getTime() : Number.NaN
	return {
		...(Number.isNaN(receivedAt) ? {} : { receivedAt }),
		...(alert.acknowledgedByName ? { by: alert.acknowledgedByName } : {}),
	}
}
