  import "dotenv/config";
  import http from "http";
  import express from "express";
  import cors from "cors";
  import helmet from "helmet";
  import { prisma } from "./lib/prisma.js";
  import { apiLimiter } from "./middleware/rateLimit.js";
  import authRoutes from "./routes/auth.routes.js";
  import usersRoutes from "./routes/users.routes.js";
  import messagesRoutes from "./routes/messages.routes.js";
  import listingsRoutes from "./routes/listings.routes.js";
  import { initSocket } from "./socket.js";
  import mediaRoutes from "./routes/media.routes.js";

  const app = express();

  // live server par Nginx / Render ke peeche ho to ise on karo
  // app.set("trust proxy", 1);

  // cross-origin zaroori hai, warna frontend par avatar images block hongi
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(cors({ origin: process.env.CLIENT_URL }));
  app.use(express.json({ limit: "20kb" }));
  app.use("/uploads", express.static("uploads", {
    setHeaders: (res, filePath) => {
      // SVG ke andar script ho sakti hai, use block karo
      if (filePath.endsWith(".svg")) {
        res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox");
      }
    },
  }));
  app.use("/api", apiLimiter);

  app.use("/api/auth", authRoutes);
  app.use("/api/users", usersRoutes);
  app.use("/api/messages", messagesRoutes);
  app.use("/api/listings", listingsRoutes);
  app.use("/api/media", mediaRoutes);
  app.get("/api/health", async (req, res) => {
    const users = await prisma.user.count();
    res.json({ status: "ok", users });
  });

  const server = http.createServer(app);
  const io = initSocket(server);
  app.set("io", io);

  const PORT = process.env.PORT || 5000;
  server.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));