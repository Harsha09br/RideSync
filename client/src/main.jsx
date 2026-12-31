import { createContext, useContext, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Link, Navigate, useNavigate } from 'react-router-dom';
import { api, errorText } from './api';
import Room from './Room';
import './index.css';

const Auth = createContext();
export const useAuth = () => useContext(Auth);

function Sign({ mode }) {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({}), [error, setError] = useState('');
  const register = mode === 'register';
  if (user) return <Navigate to="/" />;
  const submit = async e => {
    e.preventDefault(); setError('');
    try { setUser((await api.post(`/auth/${mode}`, form)).data.user); }
    catch (err) { setError(errorText(err)); }
  };
  const field = (key, label, type = 'text') => (
    <label className="block">{label}
      <input className="input" type={type} required value={form[key] || ''} onChange={e => setForm({ ...form, [key]: e.target.value })} />
    </label>
  );
  return (
    <main className="mx-auto max-w-sm p-6">
      <h1 className="title">RideSync</h1>
      <p className="mb-4">{register ? 'Create your rider account.' : 'Log in to ride with your group.'}</p>
      <form onSubmit={submit} className="space-y-3">
        {register && field('name', 'Full name')}
        {field('email', 'Email address', 'email')}
        {field('password', 'Password', 'password')}
        {register && field('confirmPassword', 'Confirm password', 'password')}
        {error && <p role="alert" className="text-red-700">{error}</p>}
        <button className="btn w-full">{register ? 'Create account' : 'Log in'}</button>
      </form>
      <Link className="mt-4 block underline" to={register ? '/login' : '/register'}>{register ? 'I already have an account' : 'Create an account'}</Link>
    </main>
  );
}

function Home() {
  const { user, logout } = useAuth();
  const go = useNavigate();
  const [rooms, setRooms] = useState([]), [code, setCode] = useState(''), [error, setError] = useState('');
  useEffect(() => { api.get('/rooms').then(r => setRooms(r.data.rooms)).catch(e => setError(errorText(e))); }, []);
  const enter = async (path, body) => {
    try { go(`/room/${(await api.post(path, body)).data.room.roomCode}`); }
    catch (e) { setError(errorText(e)); }
  };
  return (
    <main className="mx-auto max-w-xl p-6 space-y-5">
      <header className="flex justify-between items-center"><h1 className="title">RideSync</h1>
        <span>{user.name} <button className="underline ml-2" onClick={logout}>Log out</button></span></header>
      <button className="btn w-full" onClick={() => enter('/rooms')}>Create room</button>
      <form className="flex gap-2" onSubmit={e => { e.preventDefault(); enter('/rooms/join', { roomCode: code }); }}>
        <input className="input uppercase" aria-label="Room code" placeholder="Room code" maxLength={6} required value={code} onChange={e => setCode(e.target.value)} />
        <button className="btn">Join room</button>
      </form>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <section><h2 className="heading">Your active rooms</h2>
        {!rooms.length && <p>No rooms yet. Create one or enter a code.</p>}
        {rooms.map(r => <Link key={r.roomCode} to={`/room/${r.roomCode}`} className="block border-b py-2"><b>{r.roomCode}</b> {r.destinationName || 'No destination yet'}</Link>)}
      </section>
    </main>
  );
}

function App() {
  const [user, setUser] = useState(undefined);
  useEffect(() => {
    api.get('/auth/me').then(r => setUser(r.data.user)).catch(() => setUser(null));
    const id = api.interceptors.response.use(r => r, e => { if (e.response?.status === 401) setUser(null); return Promise.reject(e); });
    return () => api.interceptors.response.eject(id);
  }, []);
  const logout = async () => { await api.post('/auth/logout'); setUser(null); };
  if (user === undefined) return <p className="p-6">Loading…</p>;
  const guard = page => user ? page : <Navigate to="/login" />;
  return (
    <Auth.Provider value={{ user, setUser, logout }}>
      <BrowserRouter><Routes>
        <Route path="/login" element={<Sign mode="login" key="l" />} />
        <Route path="/register" element={<Sign mode="register" key="r" />} />
        <Route path="/" element={guard(<Home />)} />
        <Route path="/room/:code" element={guard(<Room />)} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes></BrowserRouter>
    </Auth.Provider>
  );
}
createRoot(document.getElementById('root')).render(<App />);
