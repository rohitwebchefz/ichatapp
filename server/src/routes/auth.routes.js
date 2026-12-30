import fs from "fs";
import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import multer from "multer";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { createOtp, verifyOtp } from "../lib/otp.js";
import { sendOtpEmail } from "../lib/mailer.js";
import { loginLimiter, emailLimiter, registerLimiter, otpLimiter } from "../middleware/rateLimit.js";

const router = Router();

// ---------- AVATAR UPLOAD ----------
const AVATAR_DIR = "uploads/avatars";
fs.mkdirSync(AVATAR_DIR, { recursive: true });

const EXT = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" };

const upload = multer({
  storage: multer.diskStorage({
    destination: AVATAR_DIR,
    filename: (req, file, cb) => cb(null, `${req.userId}-${Date.now()}${EXT[file.mimetype]}`),
  }),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) =>
    EXT[file.mimetype] ? cb(null, true) : cb(new Error("Only JPG, PNG or WEBP allowed")),
}).single("avatar");

const removeFile = (p) => p && fs.unlink(p.replace(/^\//, ""), () => {});

// ---------- HELPERS ----------
const signToken = (userId) =>
  jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: "7d" });

const publicUser = (u) => ({
  id: u.id,
  username: u.username,
  email: u.email,
  phoneNumber: u.phoneNumber,
  avatar: u.avatar,
  createdAt: u.createdAt,
});

// REGISTER
router.post("/register", registerLimiter, async (req, res) => {
  try {
    const { username, email, password } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({ message: "All fields are required" });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters" });
    }

    const existing = await prisma.user.findFirst({
      where: { OR: [{ email }, { username }] },
    });

    if (existing) {
      if (existing.deletedAt && existing.email === email) {
        return res.status(409).json({ message: "This account was deleted. Login to restore it." });
      }
      // same email, registered earlier but never verified -> just resend code
      if (existing.email === email && !existing.emailVerified) {
        const code = await createOtp(existing.id, "VERIFY_EMAIL");
        await sendOtpEmail(email, code, "verify");
        return res.json({ message: "Account not verified yet. New code sent.", email });
      }
      return res.status(409).json({ message: "Email or username already taken" });
    }

    const hashed = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { username, email, password: hashed },
    });

    const code = await createOtp(user.id, "VERIFY_EMAIL");
    await sendOtpEmail(user.email, code, "verify");

    res.status(201).json({ message: "Verification code sent to your email", email: user.email });
  } catch (err) {
    console.error(err);
    res.status(err.status || 500).json({ message: err.status ? err.message : "Server error" });
  }
});

// LOGIN (restores a deleted account after confirmation)
router.post("/login", loginLimiter, emailLimiter, async (req, res) => {
  try {
    const { email, password, restore } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const ok = await bcrypt.compare(password, user.password);
    if (!ok) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    if (!user.emailVerified) {
      return res.status(403).json({
        message: "Please verify your email first",
        needsVerification: true,
        email: user.email,
      });
    }

    let account = user;

    if (user.deletedAt) {
      if (restore !== true) {
        return res.status(403).json({
          message: "Your account is deleted. Do you want to restore it?",
          canRestore: true,
        });
      }
      account = await prisma.user.update({
        where: { id: user.id },
        data: { deletedAt: null },
      });
    }

    res.json({ user: publicUser(account), token: signToken(account.id) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// CURRENT USER (protected)
router.get("/me", requireAuth, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json({ user: publicUser(user) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// EDIT PROFILE
router.patch("/me", requireAuth, (req, res) => {
  upload(req, res, async (uploadErr) => {
    if (uploadErr) return res.status(400).json({ message: uploadErr.message });

    const newAvatar = req.file ? `/${AVATAR_DIR}/${req.file.filename}` : null;
    const fail = (status, message) => {
      removeFile(newAvatar);
      return res.status(status).json({ message });
    };

    try {
      const { username, phoneNumber } = req.body || {};
      const data = {};

      if (username !== undefined) {
        if (!username.trim()) return fail(400, "Username is required");
        data.username = username.trim();
      }
      if (phoneNumber !== undefined) {
        const phone = phoneNumber.trim();
        if (phone && !/^\+?\d{10,15}$/.test(phone)) return fail(400, "Invalid phone number");
        data.phoneNumber = phone || null;
      }
      if (newAvatar) data.avatar = newAvatar;

      const old = await prisma.user.findUnique({ where: { id: req.userId } });
      const user = await prisma.user.update({ where: { id: req.userId }, data });
      if (newAvatar) removeFile(old.avatar);

      res.json({ user: publicUser(user) });
    } catch (err) {
      if (err.code === "P2002") return fail(409, "Username already taken");
      console.error(err);
      fail(500, "Server error");
    }
  });
});

// VERIFY EMAIL
router.post("/verify-email", otpLimiter, async (req, res) => {
  try {
    const { email, otp } = req.body;
    if (!email || !otp) {
      return res.status(400).json({ message: "Email and code are required" });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return res.status(400).json({ message: "Invalid code" });
    if (user.emailVerified) {
      return res.status(400).json({ message: "Email already verified. Please login." });
    }

    const result = await verifyOtp(user.id, "VERIFY_EMAIL", otp);
    if (!result.ok) return res.status(400).json({ message: result.message });

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { emailVerified: true },
    });

    res.json({ user: publicUser(updated), token: signToken(updated.id) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// RESEND VERIFY OTP
router.post("/resend-otp", otpLimiter, async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: "Email is required" });

    const user = await prisma.user.findUnique({ where: { email } });
    if (user && !user.emailVerified) {
      const code = await createOtp(user.id, "VERIFY_EMAIL");
      await sendOtpEmail(user.email, code, "verify");
    }

    // same response always, so nobody can check which emails exist
    res.json({ message: "If the account exists, a new code has been sent" });
  } catch (err) {
    console.error(err);
    res.status(err.status || 500).json({ message: err.status ? err.message : "Server error" });
  }
});

// FORGOT PASSWORD
router.post("/forgot-password", otpLimiter, async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: "Email is required" });

    const user = await prisma.user.findUnique({ where: { email } });
    if (user) {
      try {
        const code = await createOtp(user.id, "RESET_PASSWORD");
        await sendOtpEmail(user.email, code, "reset");
      } catch (e) {
        if (!e.status) throw e; // ignore cooldown error, keep response generic
      }
    }

    res.json({ message: "If the email exists, a reset code has been sent" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// RESET PASSWORD
router.post("/reset-password", otpLimiter, async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;
    if (!email || !otp || !newPassword) {
      return res.status(400).json({ message: "All fields are required" });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters" });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return res.status(400).json({ message: "Invalid code" });

    const result = await verifyOtp(user.id, "RESET_PASSWORD", otp);
    if (!result.ok) return res.status(400).json({ message: result.message });

    const hashed = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: { password: hashed, emailVerified: true }, // OTP proves they own the email
    });

    res.json({ message: "Password updated. Please login." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// DELETE ACCOUNT (soft delete)
router.delete("/me", requireAuth, async (req, res) => {
  try {
    const { password } = req.body || {};
    if (!password) return res.status(400).json({ message: "Password is required" });

    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    const ok = await bcrypt.compare(password, user.password);
    if (!ok) return res.status(400).json({ message: "Wrong password" });

    await prisma.user.update({ where: { id: req.userId }, data: { deletedAt: new Date() } });
    res.json({ message: "Account deleted" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

export default router;