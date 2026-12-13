import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    roomId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Room",
      required: true,
      index: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    message: { type: String, required: true, maxlength: 1000, trim: true },
  },
  { timestamps: true },
);
export default mongoose.model("Message", schema);
