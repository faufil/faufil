import { readFileSync } from 'node:fs'
import { ETAT } from './scene.mjs'
export const etat = JSON.parse(readFileSync(ETAT))
