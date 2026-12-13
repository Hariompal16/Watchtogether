import { Router } from "express";
import User from "../models/User.js";
import Room from "../models/Room.js";
import Membership from "../models/Membership.js";
import { auth, signToken, cookieOptions } from "../middleware/auth.js";
export default function authRoutes(io) {
  const r = Router();
  const publicUser = (u) => ({
    id: u._id,
    name: u.name,
    username: u.username,
    email: u.email,
    avatar: u.avatar,
  });
  r.post("/register", async (req, res, next) => {
    try {
      const { name, username, email, password, confirmPassword } = req.body;
      if (!name || !username || !email || !password)
        throw Error("All fields are required");
      if (password.length < 8)
        throw Error("Password must contain at least 8 characters");
      if (password !== confirmPassword) throw Error("Passwords do not match");
      if (
        await User.exists({
          $or: [
            { email: email.toLowerCase() },
            { username: username.toLowerCase() },
          ],
        })
      )
        return res
          .status(409)
          .json({ message: "Email or username is already registered" });
      const user = await User.create({ name, username, email, password });
      res
        .cookie("token", signToken(user), cookieOptions)
        .status(201)
        .json({ user: publicUser(user) });
    } catch (e) {
      next(e);
    }
  });
  r.post("/login", async (req, res, next) => {
    try {
      const { identity, password } = req.body;
      const user = await User.findOne({
        $or: [
          { email: identity?.toLowerCase() },
          { username: identity?.toLowerCase() },
        ],
      }).select("+password");
      if (!user || !(await user.comparePassword(password || "")))
        return res.status(401).json({ message: "Invalid credentials" });
      res
        .cookie("token", signToken(user), cookieOptions)
        .json({ user: publicUser(user) });
    } catch (e) {
      next(e);
    }
  });
  r.post("/logout", auth, async (req, res, next) => {
    try {
      const rooms = await Room.find({ hostId: req.user._id, isActive: true });
      const endedAt = new Date();
      for (const room of rooms) {
        room.isActive = false;
        room.playState = "paused";
        room.currentTime = 0;
        room.currentVideoId = "";
        room.currentVideoUrl = "";
        room.videoTitle = "";
        room.broadcast = {
          ...room.broadcast?.toObject?.(),
          isLive: false,
          cameraEnabled: false,
          microphoneMuted: true,
          endedAt,
        };
        room.playbackUpdatedAt = endedAt;
        room.playbackVersion += 1;
        await room.save();
        const channel = `watch:${room._id}`;
        io.to(channel).emit("broadcast_stopped", {
          roomId: room.roomId,
          hostId: String(req.user._id),
          reason: "host_logout",
          stoppedAt: endedAt,
        });
        io.to(channel).emit("room_ended", {
          roomId: room.roomId,
          reason: "host_logout",
          message: "The host has ended this watch party.",
          endedAt,
        });
        for (const peer of await io.in(channel).fetchSockets())
          peer.leave(channel);
        await Membership.deleteMany({ roomId: room._id });
      }
      res
        .clearCookie("token", cookieOptions)
        .json({ ok: true, endedRooms: rooms.length });
    } catch (e) {
      next(e);
    }
  });
  r.get("/me", auth, (req, res) => res.json({ user: publicUser(req.user) }));
  r.patch("/me", auth, async (req, res, next) => {
    try {
      const { name, username, avatar } = req.body;
      if (
        username &&
        username !== req.user.username &&
        (await User.exists({ username: username.toLowerCase() }))
      )
        return res.status(409).json({ message: "Username already taken" });
      Object.assign(req.user, {
        name: name || req.user.name,
        username: username?.toLowerCase() || req.user.username,
        avatar: avatar ?? req.user.avatar,
      });
      await req.user.save();
      res.json({ user: publicUser(req.user) });
    } catch (e) {
      next(e);
    }
  });
  r.patch("/password", auth, async (req, res, next) => {
    try {
      const user = await User.findById(req.user._id).select("+password");
      if (!(await user.comparePassword(req.body.currentPassword || "")))
        return res
          .status(400)
          .json({ message: "Current password is incorrect" });
      if (!req.body.newPassword || req.body.newPassword.length < 8)
        return res
          .status(400)
          .json({ message: "New password must contain 8 characters" });
      user.password = req.body.newPassword;
      await user.save();
      res.json({ ok: true });
    } catch (e) {
      next(e);
    }
  });
  return r;
}
