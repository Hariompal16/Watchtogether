import jwt from "jsonwebtoken";
import User from "../models/User.js";
export const tokenFrom = (req) =>
  req.cookies?.token || req.headers.authorization?.replace("Bearer ", "");
export const auth = async (req, res, next) => {
  try {
    const token = tokenFrom(req);
    if (!token) throw Error("Authentication required");
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(payload.id);
    if (!req.user) throw Error("User unavailable");
    next();
  } catch (e) {
    res.status(401).json({ message: e.message || "Unauthorized" });
  }
};
export const signToken = (user) =>
  jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: "7d" });
export const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
  maxAge: 604800000,
};
