import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    roomId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Room",
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: ["host", "moderator", "participant"],
      default: "participant",
    },
    isActive: { type: Boolean, default: true, index: true },
    joinedAt: { type: Date, default: Date.now },
    leftAt: Date,
    lastSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);
schema.index({ roomId: 1, userId: 1 }, { unique: true });
export default mongoose.model("Membership", schema);
