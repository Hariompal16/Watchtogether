# WatchTogether

WatchTogether is a production-oriented MERN YouTube watch-party application. It lets people watch YouTube videos together in synchronized rooms, chat in real time, manage participant roles, submit playback requests, and optionally start a host-only live camera and microphone broadcast.

Live application: [https://watchtogether-1-zbdn.onrender.com](https://watchtogether-1-zbdn.onrender.com/)

## Features

- User registration, login, logout, and protected routes
- Cookie-based JWT authentication using HTTP-only cookies
- MongoDB persistence through Mongoose
- Public and private watch rooms
- Unique room IDs and invite codes
- Persistent room memberships and participant roles
- Host, moderator, and participant permissions enforced on the server
- Synchronized YouTube playback using the YouTube IFrame Player API
- Server-authoritative playback state with timestamps and version numbers
- Reconnect state restoration and playback drift correction
- Real-time participant presence and participant list
- Real-time room chat with message history
- Moderator promotion and demotion
- Participant removal and host transfer
- Playback requests from participants with host/moderator approval
- Optional LiveKit host camera and microphone broadcast
- Responsive dark, glass-style SaaS interface
- Loading states on asynchronous action buttons

## How to use the application

### 1. Create an account or sign in

Open the [live application](https://watchtogether-1-zbdn.onrender.com/) and create an account using your name, username, email, and password. Existing users can sign in with their email or username.

### 2. Create a watch party

1. Open the dashboard.
2. Select **Create watch party**.
3. Enter a room name and optional description.
4. Choose **Private** or **Public** visibility.
5. Select **Create room**.

The creator becomes the room host and receives full playback and management permissions.

### 3. Invite people

Inside a room, select **Invite** to copy the room URL. Send that link to other registered users. Guests can use the room ID or invite link from the dashboard's join field.

Public rooms can be discovered from the dashboard. Private rooms should be shared only with invited users.

### 4. Play a YouTube video

The host or a moderator can paste a YouTube watch URL, short URL, embed URL, or youtu.be URL into the video field and select **Load video**.

Supported examples:

```text
https://www.youtube.com/watch?v=VIDEO_ID
https://youtu.be/VIDEO_ID
https://www.youtube.com/embed/VIDEO_ID
```

The host and moderators can play, pause, seek, and change videos. Participants receive the synchronized playback state automatically.

### 5. Chat and manage participants

- Use the **Chat** tab to send room messages.
- Use the **People** tab to see current participants and their roles.
- The host can promote participants to moderators or demote moderators.
- The host can remove participants from the room.
- The host can transfer ownership to another participant.

### 6. Request playback control

Participants cannot directly control playback. They can select the request button below the player to request an action such as play or pause.

The host or a moderator can approve or reject pending requests.

### 7. Use the live broadcast feature

If LiveKit is configured, the host can select **Go live** to share camera and microphone audio/video with room participants.

The host can:

- Start and stop the broadcast
- Turn the camera on or off
- Mute or unmute the microphone

Participants can watch the host broadcast while remaining in the synchronized watch room.

### 8. Leave or end a room

- Participants can select **Leave room**.
- The host must either transfer ownership or select **End room**.
- Ending a room stops the watch party for everyone and makes the room inactive.

## Architecture

The project is divided into two applications:

```text
WatchTogether/
├── client/                 React + Vite frontend
│   └── src/
│       ├── components/     Reusable UI and media components
│       ├── context/        Authentication context
│       ├── pages/          Authentication, dashboard, and room pages
│       ├── services/       Axios API client
│       └── utils/          YouTube helpers
├── server/                 Express + Mongoose + Socket.IO backend
│   ├── middleware/         Authentication middleware
│   ├── models/             User, Room, Membership, Message, and request models
│   ├── routes/             Authentication, room, and LiveKit routes
│   ├── sockets/            Real-time room events and authorization
│   └── utils/              Role and permission helpers
├── package.json            Root development scripts
└── README.md
```

### Frontend

The frontend uses React, Vite, React Router, Axios, Socket.IO Client, Framer Motion, Lucide icons, YouTube IFrame Player API, and LiveKit Client.

### Backend

The backend uses Express for HTTP APIs, Mongoose for MongoDB persistence, Socket.IO for real-time communication, JWT for authentication, and LiveKit Server SDK for secure broadcast tokens.

Socket.IO rooms represent current live connections only. Persistent data such as rooms, memberships, messages, playback state, and action requests is stored in MongoDB.

Playback calculations use the persisted `playbackUpdatedAt` timestamp. This allows a late or reconnecting participant to start at the correct approximate position.

## Environment variables

### Server: `server/.env`

```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/watchtogether
JWT_SECRET=replace-with-a-long-random-secret
CLIENT_URL=http://localhost:5173

# Required only for LiveKit broadcasting
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=your-livekit-api-key
LIVEKIT_API_SECRET=your-livekit-api-secret
```

### Client: `client/.env`

```env
VITE_API_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000
```

Never commit `.env` files, JWT secrets, MongoDB credentials, or LiveKit credentials.

## Local development

### Prerequisites

- Node.js 18 or newer
- npm
- MongoDB running locally or a MongoDB Atlas connection
- Optional: a LiveKit Cloud project for live broadcasting

### Installation

1. Clone the repository and open the project directory.
2. Copy `server/.env.example` to `server/.env`.
3. Set `MONGODB_URI` and a strong `JWT_SECRET`.
4. Copy `client/.env.example` to `client/.env` if custom URLs are required.
5. Install all dependencies:

```bash
npm run install:all
```

### Start development servers

```bash
npm run dev
```

This starts:

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000`
- Health check: `http://localhost:5000/api/health`

## Production deployment on Render

The frontend and backend should be deployed as separate Render services.

### Backend Render service

Set the backend service root directory to `server` and use:

```text
Build command: npm install
Start command: npm start
```

Set these environment variables:

```env
NODE_ENV=production
MONGODB_URI=your_mongodb_atlas_connection_string
JWT_SECRET=your_long_random_secret
CLIENT_URL=https://your-frontend.onrender.com
LIVEKIT_URL=your_livekit_url
LIVEKIT_API_KEY=your_livekit_api_key
LIVEKIT_API_SECRET=your_livekit_api_secret
```

### Frontend Render service

Set the frontend service root directory to `client` and use:

```text
Build command: npm install && npm run build
Publish directory: dist
```

Set these environment variables before building:

```env
VITE_API_URL=https://your-backend.onrender.com/api
VITE_SOCKET_URL=https://your-backend.onrender.com
```

`VITE_*` variables are embedded during the frontend build, so changing them requires a new frontend deploy.

### Cross-domain authentication

When the frontend and backend use different Render domains, production cookies require:

- `NODE_ENV=production`
- HTTPS on both services
- An exact `CLIENT_URL` matching the frontend URL
- Axios requests configured with credentials
- CORS configured with credentials

If login appears successful but `/api/rooms` returns `401 Unauthorized`, check these values first and clear old browser cookies before testing again.

## API overview

### Authentication routes

```text
POST  /api/auth/register
POST  /api/auth/login
POST  /api/auth/logout
GET   /api/auth/me
PATCH /api/auth/me
PATCH /api/auth/password
```

### Room routes

```text
GET  /api/rooms
POST /api/rooms
GET  /api/rooms/resolve/:key
GET  /api/rooms/:roomId/messages
POST /api/rooms/:roomId/livekit-token
```

## Socket events

### Client events

```text
join_room
get_room_state
leave_room
end_room
playback
send_message
assign_role
remove_participant
transfer_host
request_action
review_action
broadcast_start
broadcast_stop
broadcast_update
```

### Server events

```text
sync_state
playback_updated
video_changed
participant_presence
role_assigned
host_transferred
participant_removed
participant_kicked
action_request_received
action_request_updated
new_message
broadcast_started
broadcast_stopped
broadcast_camera_updated
broadcast_microphone_updated
room_ended
room_error
```

Every management and playback event loads the caller's current membership from MongoDB before authorization. The frontend role display is only a usability layer; it is never the permission authority.

## Roles and permissions

| Role | Playback | Manage roles | Remove users | Transfer host | Review requests |
|---|---:|---:|---:|---:|---:|
| Host | Yes | Yes | Yes | Yes | Yes |
| Moderator | Yes | No | No | No | Yes |
| Participant | Request only | No | No | No | No |

## Important behavior and trade-offs

- Browser autoplay rules can prevent a remotely received `playVideo()` call until a viewer has interacted with the page. The authoritative state is still received and retried on later updates.
- YouTube availability, region restrictions, copyright restrictions, and embedding permissions are controlled by YouTube.
- The host-reconnection policy preserves host ownership and room state after a disconnect. Automatic host transfer is deliberately not performed.
- LiveKit tokens are short-lived and room-scoped. Only the current host receives camera and microphone publishing permissions.
- Socket.IO rooms represent active connections and should not be treated as the source of persistent membership data.
- The application uses HTTP-only cookies so client-side JavaScript does not directly read the JWT.

## Verification

Build the frontend with:

```bash
npm run build --prefix client
```

Check server syntax with:

```bash
node --check server/server.js
node --check server/sockets/index.js
```

## Security checklist

- Use a long, random `JWT_SECRET` in production.
- Use MongoDB Atlas network access rules carefully.
- Never commit `.env` files or credentials.
- Set `NODE_ENV=production` on the backend deployment.
- Set `CLIENT_URL` to the exact frontend origin.
- Rotate credentials that have been exposed or shared publicly.
- Use HTTPS for both frontend and backend services.

## License

This project is currently provided without a separately declared open-source license. Add a license file before distributing it publicly.
