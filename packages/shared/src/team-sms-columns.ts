// The Operation's SMS columns, read by `sms.teamSettings` and more.
import { operations } from '@faufil/db'

export const teamSmsColumns = {
	number: operations.teamSmsNumber,
	name: operations.teamSmsName,
	enabled: operations.teamSmsEnabled,
	teammatesEnabled: operations.teammateSmsEnabled,
}
