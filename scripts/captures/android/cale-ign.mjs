// La cale IGN sur le port 8092 : le 8082 est tenu par le moteur d'itinéraires de développement.
import { Server } from 'node:net'
const listen = Server.prototype.listen
Server.prototype.listen = function (port, ...rest) { return listen.call(this, port === 8082 ? 8092 : port, ...rest) }
const { startShim } = await import('../ors-ign.mjs')
startShim()
