import crypto from "crypto";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma.js";

const OTP_EXPIRY_MIN = 10;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_SEC = 60;

export async function createOtp(userId, type) {
  const last = await prisma.otp.findFirst({
    where: { userId, type },
    orderBy: { createdAt: "desc" },
  });

  if (last) {
    const elapsed = Date.now() - last.createdAt.getTime();
    if (elapsed < RESEND_COOLDOWN_SEC * 1000) {
      const wait = Math.ceil((RESEND_COOLDOWN_SEC * 1000 - elapsed) / 1000);
      const err = new Error(`Please wait ${wait}s before requesting another code`);
      err.status = 429;
      throw err;
    }
  }

  await prisma.otp.deleteMany({ where: { userId, type } });

  const code = crypto.randomInt(100000, 1000000).toString();
  const codeHash = await bcrypt.hash(code, 10);

  await prisma.otp.create({
    data: {
      userId,
      type,
      codeHash,
      expiresAt: new Date(Date.now() + OTP_EXPIRY_MIN * 60 * 1000),
    },
  });

  return code;
}

export async function verifyOtp(userId, type, code) {
  const otp = await prisma.otp.findFirst({
    where: { userId, type },
    orderBy: { createdAt: "desc" },
  });

  if (!otp) return { ok: false, message: "No code found. Please request a new one." };

  if (otp.expiresAt < new Date()) {
    await prisma.otp.delete({ where: { id: otp.id } });
    return { ok: false, message: "Code expired. Please request a new one." };
  }

  if (otp.attempts >= MAX_ATTEMPTS) {
    await prisma.otp.delete({ where: { id: otp.id } });
    return { ok: false, message: "Too many wrong attempts. Please request a new code." };
  }

  const match = await bcrypt.compare(String(code), otp.codeHash);
  if (!match) {
    await prisma.otp.update({
      where: { id: otp.id },
      data: { attempts: { increment: 1 } },
    });
    return { ok: false, message: "Invalid code" };
  }

  await prisma.otp.delete({ where: { id: otp.id } });
  return { ok: true };
}