import mongoose from 'mongoose';
const { Schema, model } = mongoose;
const id = { type: Schema.Types.ObjectId, ref: 'User', required: true };
export const User = model('User', new Schema({
  name: { type: String, required: true, maxlength: 50 },
  email: { type: String, required: true, unique: true, lowercase: true },
  passwordHash: { type: String, required: true, select: false },
}, { timestamps: true }));
export const Room = model('Room', new Schema({
  roomCode: { type: String, required: true, unique: true },
  createdBy: id, members: [id],
  destinationName: String, destinationLatitude: Number, destinationLongitude: Number,
  routeGeometry: { type: [[Number]], default: [] }, routeDistance: Number,
  recommendedSpeedKmh: { type: Number, default: 60, min: 10, max: 160 },
  isActive: { type: Boolean, default: true, index: true },
}, { timestamps: true }));
export const ALERTS = {
  LEFT: 'Turning left', RIGHT: 'Turning right', STOP: 'Stop', SLOW_DOWN: 'Slow down',
  OBSTACLE_AHEAD: 'Obstacle ahead', EMERGENCY: 'Emergency, help needed',
};
export const Alert = model('Alert', new Schema({
  roomCode: { type: String, index: true }, senderId: id, senderName: String,
  alertType: { type: String, enum: Object.keys(ALERTS), required: true }, message: String,
}, { timestamps: true }));
