# WatchTogether

A production-oriented MERN YouTube watch-party application. It uses cookie-based JWT authentication, MongoDB persistence, Socket.IO rooms, and server-authoritative playback state to keep parties synchronized.

## Features

- Registration, login, logout, protected routes, profile-ready user model, and HTTP-only auth cookies
- Private/public rooms, unique room IDs and invite codes, persistent memberships and roles
- Host/moderator/participant backend enforcement for every playback and role socket event
- YouTube IFrame Player API, timestamped server playback state, versions, reconnect state restoration and drift correction on state updates
- Real-time participant list, moderator promotion/demotion and room chat
- Server-authoritative RBAC: one host, playback-capable moderators, and watch-only participants
- Host transfer, participant removal, and persistent participant playback requests with host/moderator approval
- Responsive dark, glassy SaaS interface

## Architecture

`client/` is React + Vite. `server/` is Express, Mongoose and Socket.IO. MongoDB is the persistence layer; Socket.IO rooms only represent current live connections. Playback calculations use the persisted `playbackUpdatedAt` timestamp, so a late joiner starts at the correct approximate position.

## Local development

1. Copy `server/.env.example` to `server/.env` and set `MONGODB_URI` and a strong `JWT_SECRET`.
2. Copy `client/.env.example` to `client/.env` if using non-default URLs.
3. Install packages: `npm run install:all`
4. Run both services: `npm run dev`
5. Open `http://localhost:5173`.

MongoDB Atlas works by setting `MONGODB_URI` to an Atlas connection string. Never commit `.env` files.





## Important behavior and trade-offs

Browser autoplay rules can prevent a remotely received `playVideo()` until a viewer has interacted with the page. The app still receives the authoritative state and retries on subsequent state changes; a viewer may need to press play once in that browser. YouTube availability and embedding permissions are controlled by YouTube.

The host-reconnection policy preserves host ownership and room state on disconnect. A host can return and continue control; automatic host transfer is deliberately not performed.

## Room socket events

Client events: `join_room`, `playback`, `send_message`, `assign_role`, `remove_participant`, `transfer_host`, `request_action`, and `review_action`.

Server events: `sync_state`, `playback_updated`, `video_changed`, `role_assigned`, `host_transferred`, `participant_removed`, `participant_kicked`, `action_request_received`, `action_request_updated`, `new_message`, and `room_error`.

Every management and playback event loads the caller's current membership from MongoDB before authorization. The frontend role display is purely a usability layer; it is never the permission authority.

## Host live broadcast (LiveKit)

Set `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` in `server/.env`. The server mints 15-minute, room-scoped tokens: only the current room host receives camera/microphone publishing grants; moderators and participants receive subscription-only tokens. Credentials never reach the client. Create a LiveKit Cloud project or self-hosted LiveKit server before using **Go live**.

Live deployment URL:https://watchtogether-1-zbdn.onrender.com

# Watchtogether
