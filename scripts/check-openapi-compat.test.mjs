import assert from 'node:assert/strict'
import { test } from 'node:test'

import { breakingChanges } from './check-openapi-compat.mjs'

function doc({ fields = ['id', 'name'], params = [{ in: 'path', name: 'id', required: true }] } = {}) {
	return {
		paths: {
			'/operations/{id}/pois': {
				get: {
					parameters: params,
					responses: {
						200: {
							content: {
								'application/json': {
									schema: {
										type: 'object',
										properties: {
											pois: { type: 'array', items: { $ref: '#/components/schemas/Poi' } },
										},
									},
								},
							},
						},
					},
				},
			},
		},
		components: {
			schemas: {
				Poi: {
					type: 'object',
					properties: Object.fromEntries(fields.map((f) => [f, { type: 'string' }])),
				},
			},
		},
	}
}

test('an added field or route is fine', () => {
	const current = doc({ fields: ['id', 'name', 'address'] })
	current.paths['/me'] = { get: { responses: {} } }
	assert.deepEqual(breakingChanges(doc(), current), [])
})

test('a removed field is refused, through a $ref and an array', () => {
	assert.deepEqual(breakingChanges(doc(), doc({ fields: ['id'] })), [
		'GET /operations/{id}/pois: response field pois[].name removed',
	])
})

test('a removed route is refused', () => {
	assert.deepEqual(breakingChanges(doc(), { paths: {} }), [
		'GET /operations/{id}/pois: route removed',
	])
})

test('a removed parameter and a new required one are refused', () => {
	const current = doc({ params: [{ in: 'query', name: 'since', required: true }] })
	assert.deepEqual(breakingChanges(doc(), current), [
		'GET /operations/{id}/pois: parameter path:id removed',
		'GET /operations/{id}/pois: new required parameter query:since',
	])
})
