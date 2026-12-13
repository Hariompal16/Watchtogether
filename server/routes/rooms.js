import { Router } from "express";
import { nanoid } from "nanoid";
import Room from "../models/Room.js";
import Membership from "../models/Membership.js";
import Message from "../models/Message.js";
import { auth } from "../middleware/auth.js";
const r = Router();
const makeId = () => nanoid(10).replace(/[-_]/g, "A");
const view = async (room, userId) => {
  const membership = await Membership.findOne({ roomId: room._id, userId });
  return {
    ...room.toObject(),
    membership: membership ? { role: membership.role } : null,
    inviteUrl: `/room/${room.roomId}`,
  };
};
r.get("/", auth, async (req, res, next) => {
  try {
    const memberships = await Membership.find({ userId: req.user._id })
      .select("roomId role isActive")
      .lean();
    const memberRoomIds = memberships.map((m) => m.roomId);
    const rooms = await Room.find({
      isActive: true,
      $or: [{ visibility: "public" }, { _id: { $in: memberRoomIds } }],
    }).sort("-updatedAt");
    res.json({
      rooms: await Promise.all(rooms.map((x) => view(x, req.user._id))),
    });
  } catch (e) {
    next(e);
  }
});
r.post("/", auth, async (req, res, next) => {
  try {
    const { name, description = "", visibility = "private" } = req.body;
    if (!name?.trim()) throw Error("Room name is required");
    const room = await Room.create({
      name: name.trim(),
      description,
      visibility,
      roomId: makeId(),
      inviteCode: nanoid(8).toUpperCase(),
      hostId: req.user._id,
    });
    await Membership.create({
      roomId: room._id,
      userId: req.user._id,
      role: "host",
    });
    res.status(201).json({ room: await view(room, req.user._id) });
  } catch (e) {
    next(e);
  }
});
r.get("/resolve/:key", auth, async (req, res, next) => {
  try {
    const room = await Room.findOne({
      $or: [{ roomId: req.params.key }, { inviteCode: req.params.key }],
      isActive: true,
    });
    if (!room)
      return res.status(404).json({ message: "Room not found or has ended" });
    let member = await Membership.findOne({
      roomId: room._id,
      userId: req.user._id,
    });
    if (!member)
      member = await Membership.create({
        roomId: room._id,
        userId: req.user._id,
      });
    else if (!member.isActive) {
      member.isActive = true;
      member.leftAt = undefined;
      member.lastSeenAt = new Date();
      await member.save();
    }
    res.json({ room: await view(room, req.user._id) });
  } catch (e) {
    next(e);
  }
});
r.get("/:roomId/messages", auth, async (req, res, next) => {
  try {
    const room = await Room.findOne({ roomId: req.params.roomId });
    if (!room) return res.status(404).json({ message: "Room not found" });
    const messages = await Message.find({ roomId: room._id })
      .sort("-createdAt")
      .limit(100)
      .populate("senderId", "name username avatar")
      .lean();
    res.json({ messages: messages.reverse() });
  } catch (e) {
    next(e);
  }
});
export default r;
