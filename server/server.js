import dns from "node:dns";

dns.setServers(["8.8.8.8", "8.8.4.4"]);

import "dotenv/config";
import http from "http";
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import cookieParser from "cookie-parser";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import { Server } from "socket.io";
import authRoutes from "./routes/auth.js";
import roomRoutes from "./routes/rooms.js";
import livekitRoutes from "./routes/livekit.js";
import { socketSetup } from "./sockets/index.js";
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  },
});
app.set("trust proxy", 1);
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  }),
);
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());
app.use(morgan("dev"));
app.use("/api", rateLimit({ windowMs: 15 * 60 * 1000, max: 300 }));
app.get("/api/health", (_, res) => res.json({ ok: true }));
app.use("/api/auth", authRoutes(io));
app.use("/api/rooms", roomRoutes);
app.use("/api/rooms", livekitRoutes);
app.use((err, req, res, next) => {
  console.error(err);
  res.status(400).json({ message: err.message || "Request failed" });
});
socketSetup(io);
mongoose
  .connect(process.env.MONGODB_URI)
  .then(() =>
    server.listen(process.env.PORT || 5000, () => console.log("API ready")),
  )
  .catch((e) => {
    console.error("MongoDB connection failed:", e.message);
    process.exit(1);
  });
