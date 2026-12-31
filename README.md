# RideSync – Real-Time Motorcycle Group Riding Application

**Ride Together. Stay Connected. Ride Safer.**

RideSync is a real-time motorcycle group riding application built using the MERN stack. It allows up to five riders to create or join a private riding room, share a common destination and route, track each other's live GPS locations, monitor estimated speeds, and communicate through instant riding alerts.

The application is designed to help motorcycle groups stay connected and improve coordination during group rides.

---

## Problem Statement

During group rides, riders can become separated because of traffic, road conditions, unfamiliar routes, or differences in riding speed. Communicating important instructions while riding can also be difficult.

RideSync addresses these challenges by providing a shared riding environment where members can view each other's locations, follow a common route, monitor speed estimates, and send quick riding alerts.

## Features

- **User Authentication:** Register and log in using securely hashed passwords.
- **Private Riding Rooms:** Create or join a room using a unique six-character room code.
- **Five-Rider Capacity:** Supports a maximum of five riders per room.
- **Shared Destination and Route:** The room creator can select a destination and share the route with other members.
- **Live GPS Tracking:** View the real-time locations of connected riders on an interactive map.
- **Speed Estimation:** Display estimated riding speeds using GPS data.
- **Speed Safety Warnings:** Configure a recommended speed threshold and receive warnings when it is exceeded.
- **Instant Riding Alerts:** Send LEFT, RIGHT, STOP, SLOW DOWN, OBSTACLE AHEAD, and EMERGENCY alerts to other room members.
- **Real-Time Communication:** Socket.IO synchronizes rider locations, alerts, and room updates without refreshing the page.
- **Alert History:** Store and retrieve recent riding alerts.

## Application Screenshots

The following screenshots are stored in the `snapshots/` folder.

> Replace the example image filenames below with the actual filenames in your folder.

| Application Screen | Preview |
|---|---|
| Login | ![Login](snapshots/login.png) |
| Dashboard | ![Dashboard](snapshots/dashboard.png) |
| Create or Join Room | ![Room](snapshots/room.png) |
| Live Riding Map | ![Live Map](snapshots/live-map.png) |
| Riding Alerts | ![Alerts](snapshots/alerts.png) |

## Technology Stack

### Frontend

| Technology | Purpose |
|---|---|
| React | Component-based user interface |
| Vite | Frontend development and build tooling |
| JavaScript | Application logic |
| Tailwind CSS | UI styling |
| React Router | Client-side navigation |
| Axios | HTTP requests to the backend |
| Socket.IO Client | Real-time communication |
| Leaflet / React-Leaflet | Interactive maps |
| OpenStreetMap | Map tiles |

### Backend

| Technology | Purpose |
|---|---|
| Node.js | JavaScript runtime |
| Express.js | REST API and server |
| MongoDB | Data storage |
| Mongoose | MongoDB object modeling |
| Socket.IO | Real-time event communication |
| bcrypt | Password hashing |
| JSON Web Token (JWT) | User authentication |
| dotenv | Environment configuration |
| express-validator | Request validation |
| express-rate-limit | Request rate limiting |

### External Services

- **Nominatim:** Destination search and geocoding.
- **OSRM:** Route geometry and distance information.
- **OpenStreetMap:** Map data and tiles.

### Development Tools

- Visual Studio Code
- Git and GitHub
- CodeZero AI – AI-assisted development and project documentation.

CodeZero was used as a development assistant during the project. It supported the development workflow and documentation process. It is not a runtime dependency of RideSync.

## System Architecture

RideSync follows a client-server architecture using the MERN stack.

```text
             React Frontend
          (Vite + Tailwind CSS)
                    |
          REST API / Socket.IO
                    |
             Node.js Server
              (Express.js)
                    |
          ---------------------
          |                   |
       MongoDB             Socket.IO
       Database          Room Events
          |                   |
       User Data         Connected Riders
       Room Data         Live Locations
       Alert Data        Riding Alerts
```

The React frontend communicates with the Express backend through REST APIs for standard operations and Socket.IO for real-time updates. MongoDB stores application data, while live location updates are maintained in server memory.

## Project Structure

```text
RideSync/
│
├── client/
│   ├── src/
│   │   ├── main.jsx
│   │   ├── Room.jsx
│   │   └── speed.js
│   ├── package.json
│   └── ...
│
├── server/
│   ├── server.js
│   ├── models.js
│   ├── test.js
│   ├── package.json
│   └── .env.example
│
├── snapshots/
│   └── Application screenshots
│
├── docs/
│   └── Technical documentation
│
└── README.md
```

*This is a simplified overview. Refer to the actual project directory for the complete file structure.*

## Installation and Setup – Windows 11

### Prerequisites

Install the following:

1. [Node.js 22 LTS](https://nodejs.org/) (22.12 or later).
2. [MongoDB Community Server](https://www.mongodb.com/try/download/community).
3. Git (optional).

### 1. Start MongoDB

If MongoDB was installed as a Windows service, open PowerShell:

```powershell
Get-Service MongoDB
```

If the service is stopped, open PowerShell as Administrator and run:

```powershell
Start-Service MongoDB
```

### 2. Configure the Backend

Open PowerShell in the RideSync project directory:

```powershell
cd server
npm install
Copy-Item .env.example .env
```

Generate a secure JWT secret:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Add the generated value to the `JWT_SECRET` variable in `server/.env`.

Configure the remaining environment variables according to `.env.example`.

Start the backend:

```powershell
npm start
```

### 3. Configure the Frontend

Open a second PowerShell terminal:

```powershell
cd client
npm install
npm run dev
```

### 4. Open the Application

Open the following address in your browser:

**Frontend:** http://localhost:5173

**Backend health check:** http://localhost:5000/api/health

## Test Accounts

For local development and demonstration, the project includes a test-user seeding script.

From the `server` directory:

```powershell
npm run seed
```

| Email | Password |
|---|---|
| rider1@mail.com | 12345 |
| rider2@mail.com | 12345 |
| rider3@mail.com | 12345 |
| rider4@mail.com | 12345 |
| rider5@mail.com | 12345 |

**Important:** These are development-only credentials. Do not use them in production or deploy seeded accounts publicly. Running the seed script again resets these test accounts.

## REST API

All API endpoints are under `/api`.

| Method | Endpoint | Description |
|---|---|---|
| POST | `/auth/register` | Register a new user |
| POST | `/auth/login` | Authenticate a user |
| POST | `/auth/logout` | Log out |
| GET | `/auth/me` | Retrieve the authenticated user |
| GET | `/rooms` | List rooms |
| POST | `/rooms` | Create a room |
| POST | `/rooms/join` | Join using a room code |
| GET | `/rooms/:code` | Retrieve room details |
| POST | `/rooms/:code/leave` | Leave a room |
| PUT | `/rooms/:code/destination` | Update the shared destination |
| PUT | `/rooms/:code/speed-limit` | Configure the speed threshold |
| GET | `/rooms/:code/alerts` | Retrieve recent alerts |
| GET | `/health` | Check server and database status |

For detailed request and response examples, see the API documentation.

## Socket.IO Events

RideSync uses Socket.IO for real-time communication.

### Client-to-Server Events

| Event | Purpose |
|---|---|
| `join-room` | Join a riding room |
| `leave-room` | Leave a riding room |
| `location-update` | Send GPS coordinates and speed information |
| `send-alert` | Broadcast a riding alert |

### Server-to-Client Events

| Event | Purpose |
|---|---|
| `room-joined` | Confirm room membership |
| `rider-joined` | Notify when a rider joins |
| `rider-left` | Notify when a rider leaves |
| `existing-riders` | Share current rider information |
| `location-updated` | Broadcast location changes |
| `receive-alert` | Deliver riding alerts |
| `destination-updated` | Notify members of route changes |
| `speed-limit-updated` | Notify members of threshold changes |
| `speed-warning` | Deliver speed safety warnings |
| `room-error` | Report room-related errors |
| `connection-status` | Communicate connection status |

## How RideSync Works

### Authentication

User passwords are hashed using bcrypt. Authentication uses JWT stored in an HttpOnly cookie with SameSite protection. The cookie is configured as Secure in production.

### Room Creation and Joining

A logged-in rider creates a private room and receives a unique six-character room code. Other riders can join using that code. Each room supports up to five members.

### Destination and Route Sharing

The room creator searches for or selects a destination on the map. Nominatim provides destination search, and OSRM provides route geometry. After confirmation, the route is shared with the other room members.

### Live GPS Tracking

The browser Geolocation API uses `watchPosition()` to obtain location updates. Coordinates are sent through Socket.IO at most once every two seconds. The server maintains the latest locations in memory and broadcasts them to members of the same room.

### Speed Estimation

RideSync uses device-provided GPS speed when available. Otherwise, it estimates speed using the distance between consecutive GPS coordinates and the elapsed time.

Readings with poor GPS accuracy, speeds above 250 km/h, or impossible location jumps are ignored.

### Speed Safety Warnings

The creator can configure a recommended speed threshold. The application uses multiple readings to detect sustained threshold violations, applies a cooldown period, and clears warnings when speed drops sufficiently below the threshold.

The default threshold is 60 km/h. This is a configurable safety recommendation, not a legal speed limit.

### Riding Alerts

Every room member can send alerts to other members using one-tap controls. Alerts are stored in MongoDB and delivered through Socket.IO.

## Testing

Run the frontend tests:

```powershell
cd client
npm test
```

Run the backend tests:

```powershell
cd server
npm test
```

**Backend testing warning:** The backend test suite requires MongoDB and erases the `ridesync_test` database, or the database configured through `TEST_MONGO_URI`. Do not run it against a database containing important data.

### Manual Testing

Use separate browser profiles or different devices to test:

1. Register and log in with multiple riders.
2. Create a riding room.
3. Join the room using its code.
4. Verify the five-rider capacity.
5. Allow GPS permissions.
6. Verify live location updates on the map.
7. Set a destination and check route sharing.
8. Check speed estimation and safety warnings.
9. Send alerts and verify that other members receive them.
10. Leave the room and verify that the rider is removed.

Chrome DevTools → Sensors can be used to simulate GPS locations during desktop testing.

## Using RideSync on Real Phones

Browser geolocation requires HTTPS or localhost.

For local network demonstration through a secure tunnel, one option is Cloudflare Tunnel:

```powershell
cloudflared tunnel --url http://localhost:5173
```

Configure `CLIENT_URL` in `server/.env` with the generated HTTPS address and restart the backend. Open the HTTPS address on the phones.

## Technical Documentation

Detailed technical documentation is maintained separately in the `docs/` directory.

Planned documentation structure:

- [Project Overview](docs/01_PROJECT_OVERVIEW.md)
- [Project Structure](docs/02_PROJECT_STRUCTURE.md)
- [Technology Stack](docs/03_TECHNOLOGY_STACK.md)
- [Database Documentation](docs/04_DATABASE_DOCUMENTATION.md)
- [Backend Documentation](docs/05_BACKEND_DOCUMENTATION.md)
- [REST API Documentation](docs/06_API_DOCUMENTATION.md)
- [Socket.IO Documentation](docs/07_SOCKET_IO_DOCUMENTATION.md)
- [Frontend Documentation](docs/08_FRONTEND_DOCUMENTATION.md)
- [Live Location and Maps](docs/09_LIVE_LOCATION_AND_MAPS.md)
- [Speed and Alert System](docs/10_SPEED_AND_ALERT_SYSTEM.md)
- [Authentication and Security](docs/11_AUTHENTICATION_AND_SECURITY.md)
- [Setup and Installation](docs/12_SETUP_AND_INSTALLATION.md)
- [Testing Guide](docs/13_TESTING_GUIDE.md)
- [Data Flow and Architecture](docs/14_DATA_FLOW_AND_SYSTEM_ARCHITECTURE.md)
- [Troubleshooting](docs/15_TROUBLESHOOTING.md)
- [Future Enhancements](docs/16_FUTURE_ENHANCEMENTS.md)

## Limitations

- GPS tracking works in the foreground; keep the screen active during a ride.
- GPS speed is an estimate and may not always be accurate.
- Public Nominatim and OSRM services have usage limitations.
- Routes are not motorcycle-specific and do not provide turn-by-turn navigation.
- Live rider locations are maintained in server memory rather than persisted in MongoDB.
- The current architecture is designed around a single server instance.
- The application has not undergone a full production security audit.

**Safety:** Do not operate or interact with the application screen while riding. Set up the route and alerts before starting the ride.

## Future Enhancements

- Voice-based riding alerts.
- Wake Lock support to keep the display active.
- Installable Progressive Web App (PWA).
- Motorcycle-specific navigation.
- Push notifications.
- Improved GPS accuracy and reconnection handling.
- Mobile application.
- Self-hosted routing services.
- Automated end-to-end testing.

## Development Approach

RideSync was developed as a MERN-stack project with AI-assisted development support using CodeZero. The application code, dependencies, and configuration are maintained in the project repository.

---

**Project:** RideSync  
**Category:** MERN Stack / Real-Time Web Application  
**Development Tools:** Visual Studio Code, Git, GitHub, CodeZero AI