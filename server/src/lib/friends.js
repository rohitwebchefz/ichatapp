import { prisma } from "./prisma.js";

// dono ids se ek hi key banti hai, chahe request kisi ne bhi bheji ho
export const pairKey = (a, b) => `${Math.min(a, b)}:${Math.max(a, b)}`;

export const areFriends = async (a, b) => {
  const [row, block] = await Promise.all([
    prisma.friendRequest.findUnique({ where: { pairKey: pairKey(a, b) } }),
    prisma.block.findFirst({
      where: { OR: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] },
    }),
  ]);
  return row?.status === "ACCEPTED" && !block;
};