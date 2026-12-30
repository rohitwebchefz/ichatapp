import rateLimit from "express-rate-limit";

const limiter = (windowMin, limit, message, extra = {}) =>
  rateLimit({
    windowMs: windowMin * 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message },
    ...extra,
  });

// poori API par
export const apiLimiter = limiter(15, 500, "Too many requests. Try again later.");

// ek IP se 10 galat login
export const loginLimiter = limiter(15, 10, "Too many login attempts. Try again after 15 minutes.", {
  skipSuccessfulRequests: true,
});

// ek email par 5 galat login, chahe IP badalta rahe
export const emailLimiter = limiter(15, 5, "Too many attempts for this account. Try again after 15 minutes.", {
  skipSuccessfulRequests: true,
  keyGenerator: (req) => String(req.body?.email || "").trim().toLowerCase(),
  skip: (req) => !req.body?.email,
});

// ek IP se ghante mein 5 register
export const registerLimiter = limiter(60, 5, "Too many accounts created. Try again after 1 hour.");

// OTP bhejna aur verify karna
export const otpLimiter = limiter(15, 8, "Too many attempts. Try again after 15 minutes.");