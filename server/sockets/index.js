import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Room from "../models/Room.js";
import Membership from "../models/Membership.js";
import Message from "../models/Message.js";
import ActionRequest from "../models/ActionRequest.js";
import {
  Roles,
  canControlPlayback,
  hasPermission,
} from "../utils/permissions.js";
const roomName = (id) => `watch:${id}`;
async function state(room) {
  const members = await Membership.find({ roomId: room._id, isActive: true })
    .populate("userId", "name username avatar")
    .lean();
  const now = Date.now();
  let position = room.currentTime;
  if (room.playState === "playing")
    position += Math.max(
      0,
      (now - new Date(room.playbackUpdatedAt).getTime()) / 1000,
    );
  return {
    roomId: room.roomId,
    videoId: room.currentVideoId,
    videoUrl: room.currentVideoUrl,
    videoTitle: room.videoTitle,
    playState: room.playState,
    currentTime: position,
    updatedAt: room.playbackUpdatedAt,
    version: room.playbackVersion,
    broadcast: room.broadcast || { isLive: false },
    participants: members.map((m) => ({
      id: m.userId._id,
      name: m.userId.name,
      username: m.userId.username,
      avatar: m.userId.avatar,
      role: m.role,
    })),
  };
}
export function socketSetup(io) {
  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers.cookie?.match(/(?:^|; )token=([^;]+)/)?.[1];
      const { id } = jwt.verify(token, process.env.JWT_SECRET);
      socket.user = await User.findById(id);
      if (!socket.user) throw Error();
      next();
    } catch {
      next(new Error("Unauthorized"));
    }
  });
  io.on("connection", (socket) => {
    let current = null;
    const fail = (message, ack, code = "FORBIDDEN") => {
      ack?.({ ok: false, code, message });
      socket.emit("room_error", { code, message });
    };
    const memberFor = async (permission) => {
      if (!current) throw Error("Join a room first");
      const member = await Membership.findOne({
        roomId: current.room._id,
        userId: socket.user._id,
        isActive: true,
      });
      if (!member) throw Error("You are no longer a room member");
      if (permission && !hasPermission(member.role, permission))
        throw Error("You do not have permission for this action");
      current.member = member;
      return member;
    };
    const broadcastState = async (event = "sync_state", data = {}) => {
      const room = await Room.findById(current.room._id);
      io.to(roomName(room._id)).emit(event, {
        ...(await state(room)),
        ...data,
      });
      return room;
    };
    const endRoom = async (reason = "host_ended") => {
      const room = await Room.findById(current.room._id);
      if (!room?.isActive) return;
      const endedAt = new Date();
      Object.assign(room, {
        isActive: false,
        playState: "paused",
        currentTime: 0,
        currentVideoId: "",
        currentVideoUrl: "",
        videoTitle: "",
        playbackUpdatedAt: endedAt,
        playbackVersion: room.playbackVersion + 1,
      });
      await room.save();
      const channel = roomName(room._id);
      io.to(channel).emit("room_ended", {
        roomId: room.roomId,
        reason,
        message: "The host has ended this watch party.",
        endedAt,
      });
      for (const peer of await io.in(channel).fetchSockets())
        peer.leave(channel);
      await ActionRequest.deleteMany({ roomId: room._id });
      await Membership.deleteMany({ roomId: room._id });
    };
    const executePlayback = async (payload) => {
      const room = await Room.findById(current.room._id);
      const action = payload.action;
      if (!["play", "pause", "seek", "change_video"].includes(action))
        throw Error("Invalid playback action");
      const requestedTime = Math.max(0, Number(payload.currentTime) || 0);
      if (action === "change_video") {
        if (!/^[A-Za-z0-9_-]{11}$/.test(payload.videoId || ""))
          throw Error("A valid YouTube video is required");
        room.currentVideoId = payload.videoId;
        room.currentVideoUrl = payload.videoUrl || "";
        room.videoTitle = payload.videoTitle || "";
        room.currentTime = 0;
        room.playState = "paused";
      } else {
        room.currentTime = requestedTime;
        if (action === "play") room.playState = "playing";
        if (action === "pause") room.playState = "paused";
      }
      room.playbackUpdatedAt = new Date();
      room.playbackVersion += 1;
      await room.save();
      const synced = await state(room);
      io.to(roomName(room._id)).emit(
        action === "change_video" ? "video_changed" : "playback_updated",
        synced,
      );
      return synced;
    };
    socket.on("join_room", async ({ roomId }, ack) => {
      try {
        const room = await Room.findOne({ roomId, isActive: true });
        if (!room) return fail("Room not found or has ended", ack);
        let member = await Membership.findOne({
          roomId: room._id,
          userId: socket.user._id,
        });
        if (!member)
          member = await Membership.create({
            roomId: room._id,
            userId: socket.user._id,
          });
        else {
          member.isActive = true;
          member.leftAt = undefined;
          member.lastSeenAt = new Date();
          await member.save();
        }
        if (current) socket.leave(roomName(current.room._id));
        current = { room, member };
        socket.join(roomName(room._id));
        const synced = await state(room);
        socket.emit("sync_state", synced);
        socket
          .to(roomName(room._id))
          .emit("participant_presence", {
            userId: String(socket.user._id),
            online: true,
          });
        ack?.({ ok: true, state: synced });
      } catch (e) {
        fail(e.message, ack);
      }
    });
    socket.on("get_room_state", async (_, ack) => {
      if (!current) return fail("Join a room first", ack);
      ack?.({
        ok: true,
        state: await state(await Room.findById(current.room._id)),
      });
    });
    socket.on("end_room", async (_, ack) => {
      try {
        await memberFor("transferHost");
        await endRoom();
        ack?.({ ok: true });
      } catch (e) {
        fail(e.message, ack);
      }
    });
    socket.on("leave_room", async (_, ack) => {
      try {
        const member = await memberFor();
        if (member.role === Roles.HOST)
          return fail(
            "The host must end the room or transfer ownership before leaving",
            ack,
          );
        await ActionRequest.deleteMany({
          roomId: current.room._id,
          requesterId: socket.user._id,
          status: "pending",
        });
        member.isActive = false;
        member.leftAt = new Date();
        await member.save();
        socket.leave(roomName(current.room._id));
        await broadcastState("user_left", { userId: String(socket.user._id) });
        current = null;
        ack?.({ ok: true });
      } catch (e) {
        fail(e.message, ack);
      }
    });
    socket.on("broadcast_start", async (_, ack) => {
      try {
        const host = await memberFor("transferHost");
        const room = await Room.findById(current.room._id);
        if (String(room.hostId) !== String(host.userId))
          return fail("Only the active host can broadcast", ack);
        room.broadcast = {
          isLive: true,
          livekitRoomName:
            room.broadcast?.livekitRoomName || `watch-${room.roomId}`,
          hostId: socket.user._id,
          cameraEnabled: true,
          microphoneMuted: false,
          startedAt: new Date(),
        };
        await room.save();
        io.to(roomName(room._id)).emit("broadcast_started", {
          roomId: room.roomId,
          hostId: String(socket.user._id),
          hostName: socket.user.name,
          startedAt: room.broadcast.startedAt,
        });
        ack?.({ ok: true, broadcast: room.broadcast });
      } catch (e) {
        fail(e.message, ack);
      }
    });
    socket.on("broadcast_stop", async (_, ack) => {
      try {
        await memberFor("transferHost");
        const room = await Room.findById(current.room._id);
        if (!room.broadcast?.isLive) return ack?.({ ok: true });
        room.broadcast.isLive = false;
        room.broadcast.cameraEnabled = false;
        room.broadcast.microphoneMuted = true;
        room.broadcast.endedAt = new Date();
        await room.save();
        io.to(roomName(room._id)).emit("broadcast_stopped", {
          roomId: room.roomId,
          hostId: String(socket.user._id),
          reason: "host_stopped",
          stoppedAt: room.broadcast.endedAt,
        });
        ack?.({ ok: true });
      } catch (e) {
        fail(e.message, ack);
      }
    });
    socket.on(
      "broadcast_update",
      async ({ cameraEnabled, microphoneMuted }, ack) => {
        try {
          await memberFor("transferHost");
          const room = await Room.findById(current.room._id);
          if (!room.broadcast?.isLive)
            return fail("Broadcast is not live", ack);
          if (typeof cameraEnabled === "boolean") {
            room.broadcast.cameraEnabled = cameraEnabled;
            io.to(roomName(room._id)).emit("broadcast_camera_updated", {
              hostId: String(socket.user._id),
              cameraEnabled,
            });
          }
          if (typeof microphoneMuted === "boolean") {
            room.broadcast.microphoneMuted = microphoneMuted;
            io.to(roomName(room._id)).emit("broadcast_microphone_updated", {
              hostId: String(socket.user._id),
              microphoneMuted,
            });
          }
          await room.save();
          ack?.({ ok: true });
        } catch (e) {
          fail(e.message, ack);
        }
      },
    );
    socket.on("playback", async (payload, ack) => {
      try {
        await memberFor("playback");
        ack?.({ ok: true, state: await executePlayback(payload) });
      } catch (e) {
        fail(e.message, ack);
      }
    });
    socket.on("send_message", async ({ message }, ack) => {
      try {
        await memberFor();
        if (!message?.trim()) return fail("Message cannot be empty", ack);
        const doc = await Message.create({
          roomId: current.room._id,
          senderId: socket.user._id,
          message: message.trim(),
        });
        await doc.populate("senderId", "name username avatar");
        io.to(roomName(current.room._id)).emit("new_message", doc.toObject());
        ack?.({ ok: true });
      } catch (e) {
        fail(e.message, ack);
      }
    });
    socket.on("assign_role", async ({ userId, role }, ack) => {
      try {
        await memberFor("manageRoles");
        if (!["moderator", "participant"].includes(role))
          return fail("Invalid role", ack, "INVALID_ROLE");
        const target = await Membership.findOne({
          roomId: current.room._id,
          userId,
        });
        if (!target || target.role === Roles.HOST)
          return fail("Participant not found or is host", ack);
        target.role = role;
        await target.save();
        await broadcastState("role_assigned", { userId, role });
        ack?.({ ok: true });
      } catch (e) {
        fail(e.message, ack);
      }
    });
    socket.on("remove_participant", async ({ userId }, ack) => {
      try {
        await memberFor("manageParticipants");
        const target = await Membership.findOne({
          roomId: current.room._id,
          userId,
        });
        if (!target || target.role === Roles.HOST)
          return fail("Host cannot be removed", ack);
        await ActionRequest.deleteMany({
          roomId: current.room._id,
          requesterId: userId,
          status: "pending",
        });
        await Membership.deleteOne({ _id: target._id });
        const sockets = await io.in(roomName(current.room._id)).fetchSockets();
        for (const peer of sockets)
          if (String(peer.user?._id) === String(userId)) {
            peer.emit("participant_kicked", {
              roomId: current.room.roomId,
              message: "You were removed from this room",
            });
            peer.leave(roomName(current.room._id));
          }
        await broadcastState("participant_removed", { userId });
        ack?.({ ok: true });
      } catch (e) {
        fail(e.message, ack);
      }
    });
    socket.on("transfer_host", async ({ userId }, ack) => {
      try {
        const actor = await memberFor("transferHost");
        const room = await Room.findById(current.room._id);
        if (String(room.hostId) !== String(actor.userId))
          return fail("Only the active host can transfer ownership", ack);
        const target = await Membership.findOne({ roomId: room._id, userId });
        if (!target || String(target.userId) === String(actor.userId))
          return fail("Choose another room participant", ack);
        if (room.broadcast?.isLive) {
          room.broadcast.isLive = false;
          room.broadcast.cameraEnabled = false;
          room.broadcast.microphoneMuted = true;
          room.broadcast.endedAt = new Date();
          io.to(roomName(room._id)).emit("broadcast_stopped", {
            roomId: room.roomId,
            hostId: String(actor.userId),
            reason: "host_transferred",
            stoppedAt: room.broadcast.endedAt,
          });
        }
        await Membership.updateOne(
          { _id: actor._id },
          { role: Roles.PARTICIPANT },
        );
        await Membership.updateOne({ _id: target._id }, { role: Roles.HOST });
        room.hostId = target.userId;
        await room.save();
        await broadcastState("host_transferred", {
          previousHostId: String(actor.userId),
          newHostId: String(target.userId),
        });
        ack?.({ ok: true });
      } catch (e) {
        fail(e.message, ack);
      }
    });
    socket.on(
      "request_action",
      async ({ action, data = {}, actionId }, ack) => {
        try {
          const member = await memberFor();
          if (member.role !== Roles.PARTICIPANT)
            return fail("Only participants can request playback actions", ack);
          if (!["play", "pause", "seek", "change_video"].includes(action))
            return fail("Invalid requested action", ack);
          const request = await ActionRequest.create({
            roomId: current.room._id,
            requesterId: socket.user._id,
            action,
            payload: data,
            expiresAt: new Date(Date.now() + 5 * 60 * 1000),
          });
          const payload = {
            requestId: String(request._id),
            actionId,
            requesterId: String(socket.user._id),
            requesterName: socket.user.name,
            action,
            data,
            createdAt: request.createdAt,
          };
          for (const peer of await io
            .in(roomName(current.room._id))
            .fetchSockets()) {
            const m = await Membership.findOne({
              roomId: current.room._id,
              userId: peer.user._id,
            }).lean();
            if (m && canControlPlayback(m.role))
              peer.emit("action_request_received", payload);
          }
          ack?.({ ok: true, requestId: String(request._id) });
        } catch (e) {
          fail(e.message, ack);
        }
      },
    );
    socket.on(
      "review_action",
      async ({ requestId, approve, reason = "" }, ack) => {
        try {
          const reviewer = await memberFor("reviewRequests");
          const request = await ActionRequest.findOne({
            _id: requestId,
            roomId: current.room._id,
            status: "pending",
          });
          if (!request || request.expiresAt < Date.now())
            return fail(
              "Request is unavailable or expired",
              ack,
              "REQUEST_EXPIRED",
            );
          request.status = approve ? "approved" : "rejected";
          request.reviewedBy = socket.user._id;
          request.reason = reason;
          await request.save();
          if (approve)
            await executePlayback({
              action: request.action,
              ...request.payload,
            });
          const update = {
            requestId,
            status: request.status,
            reviewedBy: String(socket.user._id),
            reviewedByRole: reviewer.role,
            reason,
          };
          io.to(roomName(current.room._id)).emit(
            "action_request_updated",
            update,
          );
          ack?.({ ok: true });
        } catch (e) {
          fail(e.message, ack);
        }
      },
    );
    socket.on("request_control", async (_, ack) =>
      fail("Deprecated event: use request_action", ack, "INVALID_EVENT"),
    );
    socket.on("disconnect", async () => {
      if (current) {
        await Membership.updateOne(
          { _id: current.member._id },
          { lastSeenAt: new Date() },
        );
        socket
          .to(roomName(current.room._id))
          .emit("participant_presence", {
            userId: String(socket.user._id),
            online: false,
          });
      }
    });
  });
}
