import 'dotenv/config';
import http from 'node:http';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { Server } from 'socket.io';
import { body, validationResult } from 'express-validator';
import { User, Room, Alert, ALERTS } from './models.js';

const { JWT_SECRET, CLIENT_URL = 'http://localhost:5173', NODE_ENV } = process.env;
const DAY = 86400000;
const cookieOpts = { httpOnly: true, sameSite: 'strict', secure: NODE_ENV === 'production' };
const limit = max => rateLimit({ windowMs: 15 * 60000, limit: max, skip: () => NODE_ENV === 'test', message: { error: 'Too many attempts. Try again later.' } });
const fail = (res, status, error) => res.status(status).json({ error });
const valid = (...rules) => [...rules, (req, res, next) => {
  const e = validationResult(req);
  return e.isEmpty() ? next() : fail(res, 400, e.array()[0].msg);
}];
const publicUser = u => ({ id: String(u._id), name: u.name, email: u.email });
const verify = token => jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });

async function auth(req, res, next) {
  try {
    req.user = await User.findById(verify(req.cookies.token).sub);
    if (!req.user) throw new Error();
    next();
  } catch { fail(res, 401, 'Please log in.'); }
}

export async function start(uri = process.env.MONGO_URI, port = process.env.PORT || 5000) {
  if (!JWT_SECRET || JWT_SECRET.length < 32) throw new Error('JWT_SECRET must be at least 32 characters');
  await mongoose.connect(uri);
  await Promise.all([User.init(), Room.init()]);
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, {
    cors: { origin: CLIENT_URL, credentials: true },
    allowRequest: (req, cb) => cb(null, !req.headers.origin || req.headers.origin === CLIENT_URL),
  });
  const live = new Map(); // roomCode -> Map(userId -> rider); GPS stays in memory only
  const view = ({ userId, name, lat, lng, speed, accuracy, updatedAt }) => ({ userId, name, lat, lng, speed, accuracy, updatedAt, online: true });

  app.use(cors({ origin: CLIENT_URL, credentials: true }), express.json({ limit: '1mb' }), cookieParser());

  const signIn = (res, user, status = 200) => {
    res.cookie('token', jwt.sign({ sub: String(user._id) }, JWT_SECRET, { expiresIn: '1d' }), { ...cookieOpts, maxAge: DAY });
    res.status(status).json({ user: publicUser(user) });
  };
  const email = body('email').isEmail().withMessage('Enter a valid email.').customSanitizer(v => String(v).trim().toLowerCase());

  app.get('/api/health', (req, res) => res.json({ ok: true, db: mongoose.connection.readyState === 1 }));
  app.post('/api/auth/register', limit(20), valid(
    body('name').isString().trim().isLength({ min: 2, max: 50 }).withMessage('Name must be 2–50 characters.'), email,
    body('password').isString().isLength({ min: 8, max: 72 }).matches(/^(?=.*[A-Za-z])(?=.*\d)/).withMessage('Password needs 8–72 characters with a letter and a number.'),
    body('confirmPassword').custom((v, { req }) => v === req.body.password).withMessage('Passwords do not match.'),
  ), async (req, res) => {
    try {
      const { name, email, password } = req.body;
      signIn(res, await User.create({ name, email, passwordHash: await bcrypt.hash(password, 12) }), 201);
    } catch (e) {
      if (e.code === 11000) return fail(res, 409, 'That email is already registered.');
      throw e;
    }
  });
  app.post('/api/auth/login', limit(20), valid(email, body('password').isString().notEmpty().withMessage('Enter your password.')), async (req, res) => {
    const user = await User.findOne({ email: req.body.email }).select('+passwordHash');
    if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) return fail(res, 401, 'Wrong email or password.');
    signIn(res, user);
  });
  app.post('/api/auth/logout', (req, res) => {
    // close this user's live connections too
    try { io.in(`u:${verify(req.cookies.token).sub}`).disconnectSockets(true); } catch { /* already signed out */ }
    res.clearCookie('token', cookieOpts).json({ ok: true });
  });
  app.get('/api/auth/me', auth, (req, res) => res.json({ user: publicUser(req.user) }));

  const roomView = async room => {
    await room.populate([{ path: 'members', select: 'name' }, { path: 'createdBy', select: 'name' }]);
    return room.toObject();
  };
  // Loads an active room only for its members
  async function member(req, res, next) {
    req.room = await Room.findOne({ roomCode: req.params.code.toUpperCase(), isActive: true, members: req.user._id });
    return req.room ? next() : fail(res, 403, 'Room not found or you are not a member.');
  }
  const creator = (req, res, next) => req.room.createdBy.equals(req.user._id) ? next() : fail(res, 403, 'Only the room creator can change this.');

  app.get('/api/rooms', auth, async (req, res) => res.json({ rooms: await Room.find({ members: req.user._id, isActive: true }).select('roomCode destinationName').sort('-createdAt') }));
  app.post('/api/rooms', auth, limit(30), async (req, res) => {
    for (let i = 0; i < 5; i++) {
      const roomCode = Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[crypto.randomInt(32)]).join('');
      try {
        return res.status(201).json({ room: await roomView(await Room.create({ roomCode, createdBy: req.user._id, members: [req.user._id] })) });
      } catch (e) { if (e.code !== 11000) throw e; }
    }
    fail(res, 500, 'Could not create a room. Try again.');
  });
  app.post('/api/rooms/join', auth, limit(30), valid(body('roomCode').isString().trim().isLength({ min: 6, max: 6 }).withMessage('Room codes have 6 characters.')), async (req, res) => {
    const roomCode = req.body.roomCode.trim().toUpperCase();
    // one atomic update enforces the five-rider cap even with simultaneous joins
    const room = await Room.findOneAndUpdate({ roomCode, isActive: true, members: { $ne: req.user._id }, 'members.4': { $exists: false } }, { $push: { members: req.user._id } }, { returnDocument: 'after' })
      || await Room.findOne({ roomCode, isActive: true });
    if (!room) return fail(res, 404, 'No active room has that code.');
    if (!room.members.some(m => m.equals(req.user._id))) return fail(res, 409, 'This room is full (5 riders).');
    res.json({ room: await roomView(room) });
  });
  app.get('/api/rooms/:code', auth, member, async (req, res) => res.json({ room: await roomView(req.room) }));
  app.post('/api/rooms/:code/leave', auth, member, async (req, res) => {
    const code = req.room.roomCode, uid = String(req.user._id);
    const ended = req.room.createdBy.equals(req.user._id);
    await Room.updateOne({ _id: req.room._id }, ended ? { isActive: false } : { $pull: { members: req.user._id } });
    if (ended) {
      io.to(code).emit('room-error', { message: 'The creator ended the ride.', ended: true });
      io.in(code).disconnectSockets(true);
      live.delete(code);
    } else {
      for (const sid of live.get(code)?.get(uid)?.sockets || []) io.sockets.sockets.get(sid)?.disconnect(true);
      io.to(code).emit('rider-left', { userId: uid });
    }
    res.json({ ok: true });
  });
  app.put('/api/rooms/:code/destination', auth, member, creator, valid(
    body('name').isString().trim().isLength({ min: 1, max: 300 }).withMessage('Destination name is required.'),
    body('lat').isFloat({ min: -90, max: 90 }).withMessage('Invalid latitude.'),
    body('lng').isFloat({ min: -180, max: 180 }).withMessage('Invalid longitude.'),
    body('geometry').isArray({ max: 20000 }).custom(g => g.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))).withMessage('Invalid route.'),
    body('distance').optional({ values: 'null' }).isFloat({ min: 0 }).withMessage('Invalid distance.'),
  ), async (req, res) => {
    const { name, lat, lng, geometry, distance } = req.body;
    Object.assign(req.room, { destinationName: name, destinationLatitude: lat, destinationLongitude: lng, routeGeometry: geometry, routeDistance: distance });
    await req.room.save();
    const room = await roomView(req.room);
    io.to(room.roomCode).emit('destination-updated', room);
    res.json({ room });
  });
  app.put('/api/rooms/:code/speed-limit', auth, member, creator, valid(body('speed').isInt({ min: 10, max: 160 }).withMessage('Choose 10–160 km/h.')), async (req, res) => {
    req.room.recommendedSpeedKmh = Number(req.body.speed);
    await req.room.save();
    io.to(req.room.roomCode).emit('speed-limit-updated', { recommendedSpeedKmh: req.room.recommendedSpeedKmh });
    res.json({ ok: true });
  });
  app.get('/api/rooms/:code/alerts', auth, member, async (req, res) => res.json({ alerts: await Alert.find({ roomCode: req.room.roomCode }).sort('-createdAt').limit(50) }));
  app.use((err, req, res, next) => { console.error(err); fail(res, err.status || 500, 'Something went wrong.'); });

  io.use(async (socket, next) => {
    try {
      const token = /(?:^|;\s*)token=([^;]+)/.exec(socket.handshake.headers.cookie || '')[1];
      const { sub, exp } = verify(token);
      socket.data.user = await User.findById(sub);
      socket.data.exp = exp * 1000;
      next(socket.data.user ? undefined : new Error('unauthorized'));
    } catch { next(new Error('unauthorized')); }
  });

  io.on('connection', socket => {
    const uid = String(socket.data.user._id), name = socket.data.user.name;
    const expiry = setTimeout(() => socket.disconnect(true), socket.data.exp - Date.now());
    socket.join(`u:${uid}`);
    socket.emit('connection-status', { connected: true });
    const current = () => live.get(socket.data.code)?.get(uid);
    const roomError = message => socket.emit('room-error', { message });
    function depart() {
      const code = socket.data.code, rider = current();
      if (!code) return;
      socket.leave(code);
      socket.data.code = null;
      rider?.sockets.delete(socket.id);
      if (rider && !rider.sockets.size) {
        live.get(code).delete(uid);
        io.to(code).emit('rider-left', { userId: uid });
      }
    }
    const on = (event, fn) => socket.on(event, async (data, ack) => {
      try { await fn(data || {}, typeof ack === 'function' ? ack : () => {}); }
      catch (e) { console.error(e); roomError('Something went wrong.'); }
    });

    on('join-room', async ({ roomCode }) => {
      const code = String(roomCode).toUpperCase();
      if (!(await Room.exists({ roomCode: code, isActive: true, members: uid }))) return roomError('You are not a member of this room.');
      if (!socket.connected) return;
      if (socket.data.code !== code) depart();
      socket.join(code);
      socket.data.code = code;
      if (!live.has(code)) live.set(code, new Map());
      const riders = live.get(code);
      if (!riders.has(uid)) riders.set(uid, { userId: uid, name, sockets: new Set(), over: 0, since: 0, warning: false, warnedAt: 0, at: 0 });
      riders.get(uid).sockets.add(socket.id);
      socket.emit('room-joined', { roomCode: code });
      socket.emit('existing-riders', [...riders.values()].map(view));
      socket.to(code).emit('rider-joined', view(riders.get(uid)));
    });
    on('leave-room', async () => depart());

    on('location-update', async ({ lat, lng, speed, accuracy }) => {
      const r = current(), code = socket.data.code, now = Date.now();
      if (!r) return roomError('Join the room first.');
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return roomError('Invalid location.');
      if (now - r.at < 1000) return;
      const kmh = Number.isFinite(speed) && speed >= 0 && speed <= 250 ? Math.round(speed) : null;
      Object.assign(r, { lat, lng, speed: kmh, accuracy: Number(accuracy) || null, updatedAt: now, at: now });
      io.to(code).emit('location-updated', view(r));
      const room = await Room.findOne({ roomCode: code }).select('recommendedSpeedKmh');
      const max = room.recommendedSpeedKmh;
      const warn = active => io.to(code).emit('speed-warning', { userId: uid, name, speed: kmh, active });
      if (kmh !== null && kmh > max) {
        // needs 3 readings over 5 s or more, then a 30 s cooldown
        if (!r.over++) r.since = now;
        if (!r.warning && r.over >= 3 && now - r.since >= 5000 && now - r.warnedAt >= 30000) {
          r.warning = true; r.warnedAt = now; warn(true);
        }
      } else {
        r.over = 0;
        if (r.warning && kmh !== null && kmh <= max - 3) { r.warning = false; warn(false); }
      }
    });

    let lastAlert = 0;
    on('send-alert', async ({ type }, ack) => {
      const code = socket.data.code;
      if (!code || !(await Room.exists({ roomCode: code, isActive: true, members: uid }))) return ack({ error: 'You are not in this room.' });
      if (!Object.hasOwn(ALERTS, type)) return ack({ error: 'Unknown alert type.' });
      if (Date.now() - lastAlert < 1000) return ack({ error: 'Wait a second before sending again.' });
      lastAlert = Date.now();
      try {
        const alert = await Alert.create({ roomCode: code, senderId: uid, senderName: name, alertType: type, message: ALERTS[type] });
        io.to(code).except(`u:${uid}`).emit('receive-alert', alert);
        ack({ alert });
      } catch (e) { console.error(e); ack({ error: 'Alert was not sent. Try again.' }); }
    });
    socket.on('disconnect', () => { clearTimeout(expiry); depart(); });
  });

  await new Promise(done => server.listen(port, done));
  return { server, io, port: server.address().port };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href)
  start().then(s => console.log(`API on http://localhost:${s.port}`)).catch(e => { console.error(e.message); process.exit(1); });
