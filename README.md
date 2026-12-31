# RideSync
Motorcycle groups lose sight of each other. RideSync gives up to five riders a private room with a shared route, live locations, estimated speed and one-tap alerts.

**Stack:** React, Vite, Tailwind, React Router, Leaflet/OpenStreetMap, Nominatim, OSRM; Node, Express, Socket.IO, MongoDB/Mongoose, bcrypt, JWT.

**Layout:** `server/server.js` (auth, REST, sockets), `server/models.js`, `server/test.js`; `client/src/main.jsx` (login, home), `Room.jsx` (ride screen), `speed.js`.

## Install on Windows 11
Needs any modern PC or phone with a browser (GPS for accurate tracking).
1. Install Git (optional) and Node.js 22 LTS (22.12 or later, npm 10): https://nodejs.org
2. Install MongoDB Community Server from https://www.mongodb.com/try/download/community, choosing "Install as a Service".
3. In PowerShell, check it: `Get-Service MongoDB` should say Running (else `Start-Service MongoDB` as administrator). The database is created automatically.
4. From the RideSync folder:
```powershell
cd server
npm install
Copy-Item .env.example .env
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"   # paste into JWT_SECRET in .env
npm start
```
5. In a second PowerShell window:
```powershell
cd client
npm install
npm run dev
```
Open http://localhost:5173. API: http://localhost:5000/api/health.

## Test accounts (local use only)
With MongoDB running, run `npm run seed` in `server`. It creates rider1@mail.com to rider5@mail.com, password `12345` (running it again resets them). Registration still requires a stronger password.

## Dependencies
Server: express (API), socket.io (live events), mongoose (database), bcrypt (password hashes), jsonwebtoken (sessions), cookie-parser, cors, express-validator, express-rate-limit, dotenv; socket.io-client (tests).
Client: react, react-dom, react-router-dom, axios, socket.io-client, leaflet, react-leaflet; vite, @vitejs/plugin-react, tailwindcss, @tailwindcss/vite.

## REST API (under /api)
| Method and path | Purpose |
|---|---|
| POST /auth/register, /auth/login, /auth/logout; GET /auth/me | Account and session |
| GET /rooms, POST /rooms, POST /rooms/join | List, create, join `{roomCode}` |
| GET /rooms/:code; POST /rooms/:code/leave | Details; leave (creator leaving ends the ride) |
| PUT /rooms/:code/destination | Creator: `{name,lat,lng,geometry:[[lat,lng]],distance}` |
| PUT /rooms/:code/speed-limit | Creator: `{speed}` 10–160 |
| GET /rooms/:code/alerts | Latest 50 alerts |
| GET /health | Server and database status |

## Socket.IO
Client sends: `join-room {roomCode}`, `leave-room`, `location-update {lat,lng,speed,accuracy}`, `send-alert {type}` (with acknowledgement).
Server sends: `room-joined`, `rider-joined`, `rider-left`, `existing-riders`, `location-updated`, `receive-alert`, `destination-updated`, `speed-limit-updated`, `speed-warning`, `room-error`, `connection-status`.

## How it works
- **Login:** passwords are bcrypt-hashed. A 1-day JWT sits in an HttpOnly, SameSite=Strict cookie (Secure when `NODE_ENV=production`), never in localStorage.
- **Ride:** create a room, share the code, others join. The creator searches or clicks the map, previews the OSRM route, then confirms to share it.
- **Location:** `watchPosition`, sent at most every 2 s, kept only in server memory and sent only to the room.
- **Speed:** device speed, else distance over time. Readings with accuracy worse than 50 m, over 250 km/h or with impossible jumps are ignored.
- **Warnings:** 3 readings above the threshold over at least 5 s; 30 s cooldown; clears 3 km/h below it. Default 60 km/h. This is not a legal speed limit.
- **Alerts:** saved to MongoDB, then sent to every other room member.

## Testing
`npm test` in `client` (speed maths) and in `server` (needs MongoDB; **erases** the `ridesync_test` database, or the one in `TEST_MONGO_URI`).

By hand: use separate browser profiles (normal and private windows share only within their own type), register a rider in each, and join with one code. For the limit, register six; the sixth is refused. Chrome DevTools > Sensors can simulate locations on a desk.

**Real phones:** geolocation needs HTTPS or localhost. Run `cloudflared tunnel --url http://localhost:5173`, set `CLIENT_URL` in `server/.env` to the printed https address, restart the server and open that address on each phone.

## Troubleshooting
- Server exits: check MongoDB is running and `JWT_SECRET` has 32+ characters.
- "Cannot connect" or failed live updates: open the exact address in `CLIENT_URL`.
- No location: allow it for the site in the browser and in Windows Settings > Privacy & security > Location.

## Limitations
Foreground only (keep the screen on). GPS speed is approximate. OSRM and Nominatim are public demo services with usage limits; routes are not motorcycle-specific and there is no turn-by-turn navigation. One server instance. Not audited for production use. Do not operate the screen while riding.

## Future ideas
Voice alerts, wake lock, installable app, self-hosted routing.

## Screenshots
Add after your first ride: login, home, ride screen, alert.
