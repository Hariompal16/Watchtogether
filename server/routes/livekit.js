import { Router } from "express";
import { AccessToken, TrackSource } from "livekit-server-sdk";
import Room from "../models/Room.js";
import Membership from "../models/Membership.js";
import { auth } from "../middleware/auth.js";
const r = Router();
r.post("/:roomId/livekit-token", auth, async (req, res, next) => {
  try {
    if (
      !process.env.LIVEKIT_URL ||
      !process.env.LIVEKIT_API_KEY ||
      !process.env.LIVEKIT_API_SECRET
    )
      return res
        .status(503)
        .json({ message: "Live broadcasting is not configured" });
    const room = await Room.findOne({
      roomId: req.params.roomId,
      isActive: true,
    });
    if (!room)
      return res.status(404).json({ message: "Room not found or ended" });
    const member = await Membership.findOne({
      roomId: room._id,
      userId: req.user._id,
      isActive: true,
    });
    if (!member)
      return res
        .status(403)
        .json({ message: "Join this room before connecting to the broadcast" });
    const isHost =
      member.role === "host" && String(room.hostId) === String(req.user._id);
    const identity = `user-${req.user._id}`;
    const token = new AccessToken(
      process.env.LIVEKIT_API_KEY,
      process.env.LIVEKIT_API_SECRET,
      { identity, name: req.user.name, ttl: "15m" },
    );
    token.addGrant({
      roomJoin: true,
      room: room.broadcast?.livekitRoomName || `watch-${room.roomId}`,
      canSubscribe: true,
      canPublish: isHost,
      canPublishData: false,
      canPublishSources: isHost
        ? [TrackSource.CAMERA, TrackSource.MICROPHONE]
        : [],
    });
    res.json({
      token: await token.toJwt(),
      url: process.env.LIVEKIT_URL,
      roomName: room.broadcast?.livekitRoomName || `watch-${room.roomId}`,
      canPublish: isHost,
    });
  } catch (e) {
    next(e);
  }
});
export default r;
