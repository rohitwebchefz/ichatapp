import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import { prisma } from "./lib/prisma.js";
import { areFriends } from "./lib/friends.js";

export function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: process.env.CLIENT_URL },
  });

  const online = new Map(); // userId -> kitne sockets (tabs) connected hain

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error("No token provided"));

      const payload = jwt.verify(token, process.env.JWT_SECRET);

      const user = await prisma.user.findUnique({ where: { id: payload.userId } });
      if (!user || user.deletedAt) return next(new Error("Account not available"));

      socket.userId = user.id;
      next();
    } catch (err) {
      next(new Error("Invalid or expired token"));
    }
  });

  io.on("connection", (socket) => {
    const me = socket.userId;
    socket.join(`user:${me}`);

    // online tracking
    const count = online.get(me) || 0;
    online.set(me, count + 1);
    if (count === 0) socket.broadcast.emit("user_online", me); // pehla tab
    socket.emit("online_users", [...online.keys()]); // naye user ko current list

    socket.on("send_message", async (data, ack) => {
      const reply = typeof ack === "function" ? ack : () => {};

      try {
        const receiverId = Number(data?.receiverId);
        const content = String(data?.content || "").trim();

        if (!Number.isInteger(receiverId) || !content) {
          return reply({ ok: false, message: "receiverId and content are required" });
        }
        if (content.length > 2000) {
          return reply({ ok: false, message: "Message too long (max 2000 characters)" });
        }
        if (receiverId === me) {
          return reply({ ok: false, message: "You cannot message yourself" });
        }

        const [sender, receiver] = await Promise.all([
          prisma.user.findUnique({ where: { id: me } }),
          prisma.user.findUnique({ where: { id: receiverId } }),
        ]);

        if (!sender || sender.deletedAt) {
          return reply({ ok: false, message: "Your account is deleted" });
        }
        if (!receiver) {
          return reply({ ok: false, message: "Receiver not found" });
        }
        if (receiver.deletedAt) {
          return reply({ ok: false, message: "This user has deleted their account. You can't send messages." });
        }
        if (!(await areFriends(me, receiverId))) {
          return reply({ ok: false, message: "You can message only your friends" });
        }

        const message = await prisma.message.create({
          data: { content, senderId: me, receiverId },
        });

        socket.to(`user:${receiverId}`).to(`user:${me}`).emit("new_message", message);
        reply({ ok: true, message });
      } catch (err) {
        console.error(err);
        reply({ ok: false, message: "Server error" });
      }
    });

    // typing indicator
    socket.on("typing", (data) => {
      const receiverId = Number(data?.receiverId);
      if (!Number.isInteger(receiverId)) return;
      socket.to(`user:${receiverId}`).emit("typing", {
        senderId: me,
        isTyping: !!data.isTyping,
      });
    });

    // is user ke saare messages read mark karo
    socket.on("mark_read", async (data) => {
      try {
        const otherId = Number(data?.userId);
        if (!Number.isInteger(otherId)) return;
        await prisma.message.updateMany({
          where: { senderId: otherId, receiverId: me, readAt: null },
          data: { readAt: new Date() },
        });
      } catch (err) {
        console.error(err);
      }
    });



    // ---- video call signaling ----
    socket.on("call:offer", async ({ to, offer } = {}) => {
      try {
        const id = Number(to);
        if (!Number.isInteger(id) || id === me || !(await areFriends(me, id))) {
          return socket.emit("call:end", { from: id });
        }
        if (!online.has(id)) return socket.emit("call:end", { from: id });

        socket.to(`user:${id}`).emit("call:offer", { from: me, offer });
      } catch (err) {
        console.error(err);
      }
    });

    socket.on("call:answer", ({ to, answer } = {}) => {
      socket.to(`user:${Number(to)}`).emit("call:answer", { from: me, answer });
      socket.to(`user:${me}`).emit("call:handled"); // stop ringing in my other tabs
    });

    socket.on("call:ice", ({ to, candidate } = {}) => {
      socket.to(`user:${Number(to)}`).emit("call:ice", { from: me, candidate });
    });

    socket.on("call:end", ({ to } = {}) => {
      socket.to(`user:${Number(to)}`).emit("call:end", { from: me });
      socket.to(`user:${me}`).emit("call:handled");
    });

    socket.on("disconnect", () => {
      const left = (online.get(me) || 1) - 1;
      if (left <= 0) {
        online.delete(me);
        socket.broadcast.emit("user_offline", me); // aakhri tab band hua
      } else {
        online.set(me, left);
      }
    });
  });

  return io;
}