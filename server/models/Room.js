import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    name: { type: String, required: true, maxlength: 100 },
    description: { type: String, default: "", maxlength: 500 },
    roomId: { type: String, unique: true, index: true },
    inviteCode: { type: String, unique: true, index: true },
    hostId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    visibility: {
      type: String,
      enum: ["public", "private"],
      default: "private",
    },
    currentVideoId: { type: String, default: "" },
    currentVideoUrl: { type: String, default: "" },
    videoTitle: { type: String, default: "" },
    playState: { type: String, enum: ["playing", "paused"], default: "paused" },
    currentTime: { type: Number, default: 0 },
    playbackUpdatedAt: { type: Date, default: Date.now },
    playbackVersion: { type: Number, default: 0 },
    broadcast: {
      isLive: { type: Boolean, default: false },
      livekitRoomName: String,
      hostId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      cameraEnabled: { type: Boolean, default: false },
      microphoneMuted: { type: Boolean, default: false },
      startedAt: Date,
      endedAt: Date,
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
export default mongoose.model("Room", schema);
