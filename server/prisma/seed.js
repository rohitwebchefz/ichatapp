import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

const data = Array.from({ length: 1000 }, (_, i) => ({
  title: `Cozy stay #${i + 1}`,
  price: 40 + Math.floor(Math.random() * 300),
  lat: 28.4 + Math.random() * 0.4,
  lng: 77.0 + Math.random() * 0.4,
  image: `https://picsum.photos/seed/${i}/240/180`,
  location: "Delhi NCR",
}));

await prisma.listing.createMany({ data });
console.log("seeded");