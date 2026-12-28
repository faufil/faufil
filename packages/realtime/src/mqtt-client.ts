// Connexion générique au broker MQTT, sans décodage de topic Meshtastic (cf. docker-compose.yml).

import { serverConfig } from '@faufil/domain'
import mqtt, { type IClientOptions, type MqttClient } from 'mqtt'
import { logMqttErrors } from './mqtt-error-log'

export interface MqttConnectionOptions {
	url?: string
	connectOptions?: IClientOptions
}

export function connectMqtt(options: MqttConnectionOptions = {}): MqttClient {
	const url = options.url ?? serverConfig().mqttUrl
	const client = mqtt.connect(url, options.connectOptions)
	logMqttErrors(client, url)
	return client
}
