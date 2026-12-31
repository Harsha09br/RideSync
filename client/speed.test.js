import assert from 'node:assert';
import { gpsSpeed } from './src/speed.js';
const a = { lat: 12, lng: 77, accuracy: 5, t: 0, raw: null };
assert.equal(gpsSpeed(null, { ...a, raw: 10 }), 36);
assert.ok(Math.abs(gpsSpeed(a, { ...a, lat: 12.0009, t: 10000 }) - 36) <= 1);
assert.equal(gpsSpeed(a, { ...a, lat: 12.01, t: 2000 }), null);
assert.equal(gpsSpeed(a, { ...a, accuracy: 200, raw: 10 }), null);
assert.equal(gpsSpeed({ ...a, speed: 20 }, { ...a, raw: 40, t: 2000 }), null);
console.log('speed tests passed');
