import assert from 'node:assert/strict';
import { io as client } from 'socket.io-client';
import mongoose from 'mongoose';
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-secret-that-is-long-enough-123';
const { start } = await import('./server.js');
const uri = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/ridesync_test';
await mongoose.connect(uri); await mongoose.connection.dropDatabase(); await mongoose.disconnect();
const { server, io, port } = await start(uri, 0);
const base = `http://localhost:${port}`;
const call = async (path, method = 'GET', data, cookie = '') => {
  const r = await fetch(base + '/api' + path, { method, headers: { 'Content-Type': 'application/json', cookie }, body: data && JSON.stringify(data) });
  return { status: r.status, data: await r.json(), cookie: r.headers.get('set-cookie')?.split(';')[0], raw: r.headers.get('set-cookie') };
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const users = [];
for (let i = 0; i < 6; i++) {
  const body = { name: `Rider ${i}`, email: `r${i}@x.com`, password: 'passw0rd1', confirmPassword: 'passw0rd1' };
  const r = await call('/auth/register', 'POST', body);
  assert.equal(r.status, 201); assert.match(r.raw, /HttpOnly/); assert.equal(r.data.user.passwordHash, undefined);
  users.push(r.cookie);
  if (!i) assert.equal((await call('/auth/register', 'POST', body)).status, 409);
}
assert.match((await mongoose.connection.db.collection('users').findOne()).passwordHash, /^\$2/);
assert.equal((await call('/auth/login', 'POST', { email: 'R0@x.com', password: 'passw0rd1' })).status, 200);
assert.equal((await call('/auth/login', 'POST', { email: 'r0@x.com', password: 'nope' })).status, 401);
assert.equal((await call('/auth/me', 'GET', null, 'token=bad')).status, 401);
const code = (await call('/rooms', 'POST', {}, users[0])).data.room.roomCode;
const joins = await Promise.all(users.slice(1).map(c => call('/rooms/join', 'POST', { roomCode: code }, c)));
assert.equal(joins.filter(j => j.status === 200).length, 4);
assert.equal(joins.filter(j => j.status === 409).length, 1);
const outsider = users[1 + joins.findIndex(j => j.status === 409)];
const [a, b, c] = [users[0], ...users.slice(1).filter(u => u !== outsider)];
for (const path of ['', '/alerts']) assert.equal((await call(`/rooms/${code}${path}`, 'GET', null, outsider)).status, 403);

const connect = async cookie => {
  const s = client(base, { extraHeaders: { cookie }, transports: ['websocket'], forceNew: true });
  s.got = {};
  s.onAny((e, d) => (s.got[e] ||= []).push(d));
  await new Promise((ok, no) => { s.on('connect', ok); s.on('connect_error', no); });
  s.emit('join-room', { roomCode: code }); await sleep(200);
  return s;
};
const [A, B, C, X] = [await connect(a), await connect(b), await connect(c), await connect(outsider)];
assert.ok(X.got['room-error']);
const dest = { name: 'Nandi Hills', lat: 13.37, lng: 77.68, geometry: [[12.97, 77.59], [13.37, 77.68]], distance: 60000 };
assert.equal((await call(`/rooms/${code}/destination`, 'PUT', dest, b)).status, 403);
assert.equal((await call(`/rooms/${code}/destination`, 'PUT', dest, a)).status, 200);
assert.equal((await call(`/rooms/${code}/speed-limit`, 'PUT', { speed: 50 }, a)).status, 200);
await sleep(100);
assert.equal(B.got['destination-updated'][0].destinationName, 'Nandi Hills');
assert.equal(C.got['speed-limit-updated'][0].recommendedSpeedKmh, 50);
for (const [from, type] of [[A, 'LEFT'], [B, 'STOP'], [C, 'OBSTACLE_AHEAD']]) {
  const res = await from.emitWithAck('send-alert', { type });
  assert.equal(res.alert.alertType, type);
}
await sleep(100);
assert.deepEqual(A.got['receive-alert'].map(x => x.alertType), ['STOP', 'OBSTACLE_AHEAD']);
assert.deepEqual(B.got['receive-alert'].map(x => x.alertType), ['LEFT', 'OBSTACLE_AHEAD']);
assert.equal(X.got['receive-alert'], undefined);
assert.ok((await A.emitWithAck('send-alert', { type: 'SPEED_UP' })).error);
assert.equal((await call(`/rooms/${code}/alerts`, 'GET', null, b)).data.alerts.length, 3);
for (let i = 0; i < 4; i++) { A.emit('location-update', { lat: 12.97, lng: 77.59, speed: 80, accuracy: 5 }); await sleep(1800); }
assert.equal(B.got['location-updated'].length, 4);
assert.equal(B.got['speed-warning'].filter(w => w.active).length, 1);
assert.equal(X.got['location-updated'], undefined);
const late = await connect(b);
assert.ok(late.got['existing-riders'][0].some(r => r.lat === 12.97));
assert.equal(late.got['existing-riders'][0].length, 3);
A.disconnect(); await sleep(200);
assert.equal(C.got['rider-left'].length, 1);
assert.equal((await call('/health')).data.db, true);
console.log('end-to-end tests passed');
[B, C, X, late].forEach(s => s.disconnect()); io.close(); server.close(); await mongoose.disconnect();
