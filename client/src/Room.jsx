import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { MapContainer, TileLayer, CircleMarker, Polyline, Popup, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import { io } from 'socket.io-client';
import axios from 'axios';
import { api, errorText } from './api';
import { useAuth } from './main';
import { gpsSpeed } from './speed';

const BUTTONS = [['LEFT', 'bg-blue-700 text-white'], ['RIGHT', 'bg-blue-700 text-white'], ['STOP', 'bg-red-600 text-white'],
  ['SLOW_DOWN', 'bg-orange-500 text-black'], ['OBSTACLE_AHEAD', 'bg-amber-300 text-black'], ['EMERGENCY', 'bg-red-800 text-white ring-4 ring-red-400']];
const color = type => BUTTONS.find(b => b[0] === type)?.[1];
const label = type => type.replaceAll('_', ' ');
const time = t => t ? new Date(t).toLocaleTimeString() : 'never';

function Follow({ target }) {
  const map = useMap();
  useEffect(() => { if (target) map.setView(target, 14); }, [target?.[0], target?.[1]]);
  return null;
}
function Pick({ onPick }) { useMapEvents({ click: e => onPick(e.latlng) }); return null; }

export default function Room() {
  const code = useParams().code.toUpperCase();
  const { user } = useAuth();
  const go = useNavigate();
  const [room, setRoom] = useState(null), [riders, setRiders] = useState({}), [alerts, setAlerts] = useState([]);
  const [overlay, setOverlay] = useState(null), [warnings, setWarnings] = useState({});
  const [status, setStatus] = useState('Connecting…'), [gps, setGps] = useState('Requesting location permission…');
  const [me, setMe] = useState(null), [error, setError] = useState(''), [now, setNow] = useState(Date.now());
  const [query, setQuery] = useState(''), [results, setResults] = useState([]), [preview, setPreview] = useState(null);
  const [first, setFirst] = useState(null), [limit, setLimit] = useState(60);
  const socket = useRef(), last = useRef(), joined = useRef(false);

  const load = useCallback(() => api.get(`/rooms/${code}`).then(r => { setRoom(r.data.room); setLimit(r.data.room.recommendedSpeedKmh); }).catch(e => setError(errorText(e))), [code]);
  const loadAlerts = useCallback(() => api.get(`/rooms/${code}/alerts`).then(r => setAlerts(r.data.alerts)).catch(e => setError(errorText(e))), [code]);
  const sendLocation = () => { if (joined.current && last.current) socket.current.emit('location-update', last.current); };

  useEffect(() => {
    const s = socket.current = io();
    const upsert = r => setRiders(all => ({ ...all, [r.userId]: r }));
    s.on('connect', () => { setStatus('Connected'); s.emit('join-room', { roomCode: code }); });
    s.on('disconnect', () => { joined.current = false; setStatus('Disconnected. Reconnecting…'); setRiders({}); setWarnings({}); });
    s.on('connect_error', () => setStatus('Cannot connect. Check the server or log in again.'));
    s.on('connection-status', d => setStatus(d.connected ? 'Connected' : 'Disconnected'));
    s.on('room-joined', () => { joined.current = true; load(); loadAlerts(); sendLocation(); });
    s.on('existing-riders', list => setRiders(Object.fromEntries(list.map(r => [r.userId, r]))));
    s.on('rider-joined', r => { upsert(r); load(); });
    s.on('location-updated', upsert);
    s.on('rider-left', ({ userId }) => {
      const drop = all => { const next = { ...all }; delete next[userId]; return next; };
      setRiders(drop); setWarnings(drop); load();
    });
    s.on('destination-updated', setRoom);
    s.on('speed-limit-updated', d => { setRoom(r => r && { ...r, ...d }); setLimit(d.recommendedSpeedKmh); });
    s.on('speed-warning', w => setWarnings(all => ({ ...all, [w.userId]: w.active ? w : undefined })));
    s.on('receive-alert', a => { setOverlay(a); setAlerts(list => [a, ...list]); navigator.vibrate?.(300); });
    s.on('room-error', e => { setError(e.message); if (e.ended) { window.alert(e.message); go('/'); } });
    return () => { joined.current = false; s.emit('leave-room'); s.removeAllListeners(); s.disconnect(); };
  }, [code]);

  useEffect(() => {
    if (!navigator.geolocation) return setGps('This browser has no location support.');
    let sent = 0, prev;
    const id = navigator.geolocation.watchPosition(({ coords, timestamp }) => {
      const fix = { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy, t: timestamp, raw: coords.speed };
      fix.speed = gpsSpeed(prev, fix);
      if (coords.accuracy <= 50) prev = fix;
      last.current = fix; setMe(fix); setFirst(f => f || [fix.lat, fix.lng]);
      setGps(coords.accuracy > 50 ? `Weak GPS (±${Math.round(coords.accuracy)} m), speed paused` : `Sharing location (±${Math.round(coords.accuracy)} m)`);
      if (Date.now() - sent >= 2000) { sent = Date.now(); sendLocation(); }
    }, e => setGps(e.code === 1 ? 'Location permission denied. Allow it in your browser settings and reload.' : 'GPS unavailable. Waiting for a signal.'),
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 });
    const tick = setInterval(() => setNow(Date.now()), 3000);
    return () => { navigator.geolocation.clearWatch(id); clearInterval(tick); };
  }, [code]);

  if (!room) return <main className="p-6">{error || 'Loading room…'} <Link className="underline" to="/">Back home</Link></main>;
  const isCreator = room.createdBy._id === user.id;
  const dest = room.destinationName && [room.destinationLatitude, room.destinationLongitude];
  const fresh = t => t && now - t < 15000;
  const speedOf = r => r && fresh(r.updatedAt) && r.speed != null ? `${r.speed} km/h` : 'no reading';

  const choose = async (lat, lng, name) => {
    setResults([]); setError('');
    if (!me) return setError('Your location is needed to plan a route.');
    const plan = { name, lat, lng, geometry: [], distance: null };
    try {
      const { data } = await axios.get(`https://router.project-osrm.org/route/v1/driving/${me.lng},${me.lat};${lng},${lat}?overview=full&geometries=geojson`, { timeout: 10000 });
      plan.geometry = data.routes[0].geometry.coordinates.map(([x, y]) => [y, x]);
      plan.distance = data.routes[0].distance;
    } catch { setError('No route found. You can still share the destination without a route line.'); }
    setPreview(plan);
  };
  const search = async e => {
    e.preventDefault();
    try {
      const { data } = await axios.get('https://nominatim.openstreetmap.org/search', { params: { q: query, format: 'json', limit: 5 } });
      setResults(data);
      if (!data.length) setError('No places matched that search.');
    } catch { setError('Place search is unavailable. Click the map to pick a destination.'); }
  };
  const put = async (path, body) => {
    try { await api.put(`/rooms/${code}/${path}`, body); setPreview(null); setError(''); }
    catch (e) { setError(errorText(e)); }
  };
  const send = type => {
    if (!socket.current.connected) return setError('Alert not sent: you are offline.');
    socket.current.timeout(5000).emit('send-alert', { type }, (err, res) => {
      if (err || res.error) return setError(res?.error || 'Alert delivery was not confirmed. Try again.');
      setError(''); setAlerts(list => [res.alert, ...list]);
    });
  };
  const leave = async () => {
    if (isCreator && !window.confirm('Leaving ends the ride for everyone. Continue?')) return;
    try { await api.post(`/rooms/${code}/leave`); go('/'); } catch (e) { setError(errorText(e)); }
  };
  const shown = preview || (dest && { name: room.destinationName, lat: dest[0], lng: dest[1], geometry: room.routeGeometry, distance: room.routeDistance });
  const others = Object.values(riders).filter(r => r.userId !== user.id && r.lat != null);

  return (
    <div className="min-h-screen">
      <header className="bg-slate-800 text-white p-3 flex flex-wrap items-center gap-4">
        <Link to="/" className="title">RideSync</Link>
        <span>Room <b className="text-2xl tracking-widest">{code}</b></span>
        <button className="underline" onClick={() => navigator.clipboard?.writeText(code).catch(() => setError('Copy failed.'))}>Copy code</button>
        <span>{room.members.length}/5 riders</span><span>{user.name}</span><span role="status">{status}</span>
        <button className="ml-auto underline" onClick={leave}>{isCreator ? 'End ride' : 'Leave room'}</button>
      </header>
      {Object.values(warnings).filter(Boolean).map(w => <p key={w.userId} role="alert" className="bg-amber-300 p-2 font-bold">{w.userId === user.id ? 'You are' : `${w.name} may be`} above the recommended speed ({w.speed} km/h)</p>)}
      {error && <p role="alert" className="bg-red-100 text-red-800 p-2">{error}</p>}
      <div className="grid lg:grid-cols-[1fr_22rem]">
        <div className="h-[55vh] lg:h-[calc(100vh-4rem)] isolate">
          <MapContainer center={[20.6, 79]} zoom={5} className="h-full">
            <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap contributors. Routing: OSRM. Search: Nominatim." />
            <Follow target={shown ? [shown.lat, shown.lng] : first} />
            {isCreator && <Pick onPick={p => choose(p.lat, p.lng, `Pinned point ${p.lat.toFixed(4)}, ${p.lng.toFixed(4)}`)} />}
            {shown && <><Polyline positions={shown.geometry} /><CircleMarker center={[shown.lat, shown.lng]} radius={11} color="#dc2626"><Tooltip permanent>Destination</Tooltip></CircleMarker></>}
            {me && <CircleMarker center={[me.lat, me.lng]} radius={10} color="#1d4ed8" fillOpacity={0.9}><Tooltip permanent>You</Tooltip><Popup>{user.name}: {me.speed ?? '–'} km/h (estimate)</Popup></CircleMarker>}
            {others.map(r => <CircleMarker key={r.userId} center={[r.lat, r.lng]} radius={9} color="#7e22ce" fillOpacity={0.9}><Tooltip permanent>{r.name}</Tooltip><Popup>{r.name}: {speedOf(r)}<br />Updated {time(r.updatedAt)}</Popup></CircleMarker>)}
          </MapContainer>
        </div>
        <aside className="p-3 space-y-4 lg:overflow-y-auto lg:h-[calc(100vh-4rem)]">
          <section>
            <h2 className="heading">Send alert</h2>
            <div className="grid grid-cols-2 gap-3">{BUTTONS.map(([type, c]) => <button key={type} className={`sign ${c}`} onClick={() => send(type)}>{label(type)}</button>)}</div>
          </section>
          <section>
            <h2 className="heading">Current speed</h2>
            <p className="text-5xl font-bold">{me && fresh(me.t) && me.speed != null ? me.speed : '–'} <small className="text-lg">km/h</small></p>
            <p>GPS estimate. Recommended maximum {room.recommendedSpeedKmh} km/h (not a legal limit).</p>
            <p>{warnings[user.id] ? 'Warning: slow down when safe.' : 'No speed warning.'}</p>
            <p>{gps}</p>
            {isCreator && <div className="flex gap-2"><input aria-label="Recommended speed" className="input" type="number" min="10" max="160" value={limit} onChange={e => setLimit(e.target.value)} /><button className="btn" onClick={() => put('speed-limit', { speed: Number(limit) })}>Set speed</button></div>}
          </section>
          <section>
            <h2 className="heading">Route</h2>
            <p>Planned by {room.createdBy.name}</p>
            <p>{shown ? shown.name : 'No destination yet.'}</p>
            {shown && <p>{shown.geometry.length ? `${(shown.distance / 1000).toFixed(1)} km driving route` : 'Route line unavailable'}{preview ? ' (preview, not shared)' : ''}</p>}
            {isCreator && <>
              <form onSubmit={search} className="flex gap-2"><input className="input" placeholder="Search destination or click the map" value={query} required onChange={e => setQuery(e.target.value)} /><button className="btn">Search</button></form>
              {results.map(p => <button key={p.place_id} className="block text-left underline py-1" onClick={() => choose(Number(p.lat), Number(p.lon), p.display_name.slice(0, 300))}>{p.display_name}</button>)}
              {preview && <button className="btn w-full mt-2" onClick={() => put('destination', preview)}>Confirm and share route</button>}
            </>}
          </section>
          <section>
            <h2 className="heading">Riders</h2>
            {room.members.map(m => { const r = riders[m._id]; return <p key={m._id} className="border-b py-1"><b>{m.name}</b> {r ? 'online' : 'offline'}, {r?.lat == null ? 'no location' : fresh(r.updatedAt) ? 'location live' : 'location stale'}, {speedOf(r)}, updated {time(r?.updatedAt)}</p>; })}
          </section>
          <section>
            <h2 className="heading">Alert history</h2>
            {!alerts.length && <p>No alerts yet.</p>}
            {alerts.map(a => <p key={a._id}><b>{label(a.alertType)}</b> from {a.senderName}, {time(a.createdAt)}</p>)}
          </section>
        </aside>
      </div>
      {overlay && <div role="alertdialog" aria-label="Group alert" className={`fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 text-center p-6 ${color(overlay.alertType)}`}>
        <p className="title !text-7xl">{label(overlay.alertType)}</p>
        <p className="text-2xl">{overlay.senderName}: {overlay.message}</p><p>{time(overlay.createdAt)}</p>
        <button className="btn" onClick={() => setOverlay(null)}>Dismiss</button>
      </div>}
    </div>
  );
}
