import fs from "fs";
import { randomUUID } from "crypto";
import { Router } from "express";
import multer from "multer";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { areFriends } from "../lib/friends.js";

const router = Router();

const DIR = "uploads/messages";
fs.mkdirSync(DIR, { recursive: true });

const EXT = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/gif": ".gif",
  "image/svg+xml": ".svg",
  "video/mp4": ".mp4",
};

const upload = multer({
  storage: multer.diskStorage({
    destination: DIR,
    filename: (req, file, cb) => cb(null, `${randomUUID()}${EXT[file.mimetype]}`),
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) =>
    EXT[file.mimetype] ? cb(null, true) : cb(new Error("Only PNG, JPG, GIF, SVG or MP4 allowed")),
}).single("file");

// file save hone se pehle check
const canSend = async (req, res, next) => {
  try {
    const receiverId = Number(req.params.receiverId);
    if (!Number.isInteger(receiverId) || receiverId === req.userId) {
      return res.status(400).json({ message: "Invalid user" });
    }
    const receiver = await prisma.user.findUnique({ where: { id: receiverId } });
    if (!receiver || receiver.deletedAt || !(await areFriends(req.userId, receiverId))) {
      return res.status(403).json({ message: "You can't send messages to this user" });
    }
    req.receiverId = receiverId;
    next();
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};

router.post("/:receiverId", requireAuth, canSend, (req, res) => {
  upload(req, res, async (err) => {
    if (err) {
      const msg = err.code === "LIMIT_FILE_SIZE" ? "File must be 10 MB or smaller" : err.message;
      return res.status(400).json({ message: msg });
    }
    if (!req.file) return res.status(400).json({ message: "No file selected" });

    try {
      const message = await prisma.message.create({
        data: {
          content: "",
          mediaUrl: `/${DIR}/${req.file.filename}`,
          mediaType: req.file.mimetype,
          senderId: req.userId,
          receiverId: req.receiverId,
        },
      });

      req.app.get("io")
        .to(`user:${req.receiverId}`)
        .to(`user:${req.userId}`)
        .emit("new_message", message);

      res.status(201).json({ message });
    } catch (e) {
      fs.unlink(req.file.path, () => {});
      console.error(e);
      res.status(500).json({ message: "Server error" });
    }
  });
});

export default router;