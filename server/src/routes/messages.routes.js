import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.use(requireAuth); // is file ke saare routes protected

// UNREAD COUNTS (har user ke kitne unread messages)
router.get("/unread/counts", async (req, res) => {
  try {
    const rows = await prisma.message.groupBy({
      by: ["senderId"],
      where: { receiverId: req.userId, readAt: null },
      _count: { _all: true },
    });

    const counts = {};
    rows.forEach((r) => (counts[r.senderId] = r._count._all));
    res.json({ counts });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// CHAT HISTORY with one user
router.get("/:userId", async (req, res) => {
  try {
    const otherId = Number(req.params.userId);
    if (!Number.isInteger(otherId)) {
      return res.status(400).json({ message: "Invalid user id" });
    }

    const latest = await prisma.message.findMany({
      where: {
        OR: [
          { senderId: req.userId, receiverId: otherId },
          { senderId: otherId, receiverId: req.userId },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 100, // last 100 messages
    });

    // history khulte hi us user ke messages read mark
    await prisma.message.updateMany({
      where: { senderId: otherId, receiverId: req.userId, readAt: null },
      data: { readAt: new Date() },
    });

    res.json({ messages: latest.reverse() }); // purane upar, naye neeche
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// SEND MESSAGE
router.post("/", async (req, res) => {
  try {
    const receiverId = Number(req.body.receiverId);
    const content = String(req.body.content || "").trim();

    if (!Number.isInteger(receiverId) || !content) {
      return res.status(400).json({ message: "receiverId and content are required" });
    }
    if (content.length > 2000) {
      return res.status(400).json({ message: "Message too long (max 2000 characters)" });
    }
    if (receiverId === req.userId) {
      return res.status(400).json({ message: "You cannot message yourself" });
    }

    const receiver = await prisma.user.findUnique({ where: { id: receiverId } });
    if (!receiver) {
      return res.status(404).json({ message: "Receiver not found" });
    }

    const message = await prisma.message.create({
      data: { content, senderId: req.userId, receiverId },
    });

    res.status(201).json({ message });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

export default router;