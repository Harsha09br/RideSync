const rad = d => d * Math.PI / 180;
export function metres(a, b) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}
// km/h, or null when the reading cannot be trusted
export function gpsSpeed(prev, fix) {
  if (fix.accuracy > 50) return null;
  const dt = prev ? (fix.t - prev.t) / 1000 : 0;
  let kmh = null;
  if (Number.isFinite(fix.raw) && fix.raw >= 0) kmh = fix.raw * 3.6;
  else if (dt >= 1 && dt <= 30) {
    const d = metres(prev, fix);
    kmh = d < Math.min(fix.accuracy, 10) ? 0 : d / dt * 3.6;
  }
  if (kmh === null || kmh > 250) return null;
  // reject jumps faster than about 8 m/s², which is GPS noise
  if (prev?.speed != null && dt > 0 && dt <= 30 && (kmh - prev.speed) / 3.6 / dt > 8) return null;
  return Math.round(kmh);
}
