import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { pairKey } from "../lib/friends.js";

const router = Router();

// dono users ki list turant refresh karwao
const notify = (req, ...ids) =>
  ids.forEach((id) => req.app.get("io")?.to(`user:${id}`).emit("friend_update"));

// saare verified users, friend status ke saath
router.get("/", requireAuth, async (req, res) => {
  try {
    const me = req.userId;
    const [rows, requests, blocks] = await Promise.all([
      prisma.user.findMany({
        where: { id: { not: me }, emailVerified: true },
        select: { id: true, username: true, avatar: true, deletedAt: true },
        orderBy: { username: "asc" },
      }),
      prisma.friendRequest.findMany({ where: { OR: [{ senderId: me }, { receiverId: me }] } }),
      prisma.block.findMany({ where: { OR: [{ blockerId: me }, { blockedId: me }] } }),
    ]);

    const byOther = new Map(requests.map((r) => [r.senderId === me ? r.receiverId : r.senderId, r]));
    const iBlocked = new Set(blocks.filter((b) => b.blockerId === me).map((b) => b.blockedId));
    const blockedMe = new Set(blocks.filter((b) => b.blockedId === me).map((b) => b.blockerId));

    const users = rows
      .filter((u) => !blockedMe.has(u.id))
      .map(({ deletedAt, ...u }) => {
        const r = byOther.get(u.id);
        let friendStatus = "none";
        if (iBlocked.has(u.id)) friendStatus = "blocked";
        else if (r?.status === "ACCEPTED") friendStatus = "friends";
        else if (r) friendStatus = r.senderId === me ? "sent" : "received";

        return {
          ...u,
          username: deletedAt ? `${u.username} (Deleted)` : u.username,
          isDeleted: !!deletedAt,
          friendStatus,
        };
      })
      .filter((u) => !u.isDeleted || u.friendStatus === "friends");

    res.json({ users });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// SEND REQUEST
router.post("/:id/request", requireAuth, async (req, res) => {
  try {
    const me = req.userId;
    const other = Number(req.params.id);
    if (!Number.isInteger(other) || other === me) {
      return res.status(400).json({ message: "Invalid user" });
    }

    const target = await prisma.user.findUnique({ where: { id: other } });
    if (!target || target.deletedAt || !target.emailVerified) {
      return res.status(404).json({ message: "User not found" });
    }

    const block = await prisma.block.findFirst({
      where: { OR: [{ blockerId: me, blockedId: other }, { blockerId: other, blockedId: me }] },
    });
    if (block) return res.status(403).json({ message: "You can't send a request to this user" });

    await prisma.friendRequest.create({
      data: { pairKey: pairKey(me, other), senderId: me, receiverId: other },
    });
    notify(req, me, other);
    res.status(201).json({ message: "Request sent" });
  } catch (err) {
    if (err.code === "P2002") return res.status(409).json({ message: "Request already exists" });
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// ACCEPT REQUEST
router.post("/:id/accept", requireAuth, async (req, res) => {
  try {
    const me = req.userId;
    const other = Number(req.params.id);
    if (!Number.isInteger(other)) return res.status(400).json({ message: "Invalid user" });

    const { count } = await prisma.friendRequest.updateMany({
      where: { senderId: other, receiverId: me, status: "PENDING" },
      data: { status: "ACCEPTED" },
    });
    if (!count) return res.status(404).json({ message: "Request not found" });

    notify(req, me, other);
    res.json({ message: "Request accepted" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// REJECT / CANCEL REQUEST
router.delete("/:id/request", requireAuth, async (req, res) => {
  try {
    const me = req.userId;
    const other = Number(req.params.id);
    if (!Number.isInteger(other)) return res.status(400).json({ message: "Invalid user" });

    await prisma.friendRequest.deleteMany({
      where: { pairKey: pairKey(me, other), status: "PENDING" },
    });
    notify(req, me, other);
    res.json({ message: "Request removed" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});


// UNFRIEND
router.delete("/:id/friend", requireAuth, async (req, res) => {
  try {
    const me = req.userId;
    const other = Number(req.params.id);
    if (!Number.isInteger(other)) return res.status(400).json({ message: "Invalid user" });

    await prisma.friendRequest.deleteMany({
      where: { pairKey: pairKey(me, other), status: "ACCEPTED" },
    });
    notify(req, me, other);
    res.json({ message: "Unfriended" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// BLOCK
router.post("/:id/block", requireAuth, async (req, res) => {
  try {
    const me = req.userId;
    const other = Number(req.params.id);
    if (!Number.isInteger(other) || other === me) {
      return res.status(400).json({ message: "Invalid user" });
    }

    await prisma.$transaction([
      prisma.block.upsert({
        where: { blockerId_blockedId: { blockerId: me, blockedId: other } },
        update: {},
        create: { blockerId: me, blockedId: other },
      }),
      prisma.friendRequest.deleteMany({ where: { pairKey: pairKey(me, other), status: "PENDING" } }),
    ]);
    notify(req, me, other);
    res.json({ message: "User blocked" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// UNBLOCK
router.delete("/:id/block", requireAuth, async (req, res) => {
  try {
    const me = req.userId;
    const other = Number(req.params.id);
    if (!Number.isInteger(other)) return res.status(400).json({ message: "Invalid user" });

    await prisma.block.deleteMany({ where: { blockerId: me, blockedId: other } });
    notify(req, me, other);
    res.json({ message: "User unblocked" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

export default router;