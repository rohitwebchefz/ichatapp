import nodemailer from "nodemailer";

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT),
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export async function sendOtpEmail(to, code, purpose) {
  const isVerify = purpose === "verify";
  const subject = isVerify ? "Verify your email" : "Reset your password";
  const title = isVerify ? "Verify your email" : "Reset your password";

  // dev helper: see the OTP in the terminal even if mail is slow/not configured
  if (process.env.NODE_ENV !== "production") {
    console.log(`[DEV] OTP for ${to}: ${code}`);
  }

  await transporter.sendMail({
    from: process.env.MAIL_FROM,
    to,
    subject,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:420px;margin:auto">
        <h2>${title}</h2>
        <p>Your code is:</p>
        <p style="font-size:32px;font-weight:bold;letter-spacing:6px">${code}</p>
        <p>This code expires in 10 minutes. If you didn't request it, ignore this email.</p>
      </div>
    `,
  });
}