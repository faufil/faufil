import { join, resolve } from 'node:path'
import { serverConfig } from '@faufil/domain'

import { createLayerImportRoutes } from './routes'
import { createLayerImportService } from './service'

// The PMTiles files of the Calques liés sit next to the uploads,
// so one volume holds everything the server writes besides the database.
export const layerImportService = createLayerImportService({
	layersDir: join(resolve(serverConfig().uploadsDir), 'layers'),
})

export const layerImport = createLayerImportRoutes(layerImportService)
