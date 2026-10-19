import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluate } from './audit-gate.mjs'

const adv = (sev, ...paths) => JSON.stringify({ advisories: { 1: { severity: sev, module_name: 'm', vulnerable_versions: '<1', url: 'u', findings: [{ paths }] } } })

test('error JSON fails', () => assert.equal(evaluate(1, '{"error":{"code":"ENOTFOUND"}}').ok, false))
test('missing advisories fails', () => assert.equal(evaluate(0, '{}').ok, false))
test('spawn error fails', () => assert.equal(evaluate(null, '', new Error('x')).ok, false))
test('unexpected exit fails', () => assert.equal(evaluate(2, '{"advisories":{}}').ok, false))
test('contracts-only high passes', () => assert.equal(evaluate(1, adv('high', 'contracts>a>b')).ok, true))
test('mixed path fails', () => assert.equal(evaluate(1, adv('high', 'contracts>a', 'apps__web>x')).ok, false))
test('clean passes', () => assert.equal(evaluate(0, '{"advisories":{}}').ok, true))
