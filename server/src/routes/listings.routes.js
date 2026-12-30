import { Router } from "express";
import { prisma } from "../lib/prisma.js";

const router = Router();

const light = { id: true, title: true, price: true, lat: true, lng: true, image: true, location: true };

// A) saari listings, halka data (ek baar load hoga)
router.get("/", async (req, res) => {
  try {
    const listings = await prisma.listing.findMany({ select: light });
    res.set("Cache-Control", "public, max-age=60");
    res.json({ listings });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// B) sirf map ke andar wali listings (bahut badi data ke liye)
router.get("/bounds", async (req, res) => {
  try {
    const minLat = Number(req.query.minLat), maxLat = Number(req.query.maxLat);
    const minLng = Number(req.query.minLng), maxLng = Number(req.query.maxLng);
    if ([minLat, maxLat, minLng, maxLng].some(Number.isNaN)) {
      return res.status(400).json({ message: "Invalid bounds" });
    }

    const listings = await prisma.listing.findMany({
      where: { lat: { gte: minLat, lte: maxLat }, lng: { gte: minLng, lte: maxLng } },
      select: light,
      take: 500,
    });
    res.json({ listings });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

export default router;