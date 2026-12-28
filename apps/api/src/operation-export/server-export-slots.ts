import { exportSlots } from './export-slots'

// The two-slot limit holds for every zip this server builds: an Operation's
// export and a person's « Mes données » draw from the same two slots.
export const serverExportSlots = exportSlots(2)
