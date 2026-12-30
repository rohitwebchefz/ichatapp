// import nodemailer from "nodemailer";

// const transporter = nodemailer.createTransport({
//   host: process.env.SMTP_HOST,
//   port: Number(process.env.SMTP_PORT),
//   secure: false,
//   auth: {
//     user: process.env.SMTP_USER,
//     pass: process.env.SMTP_PASS,
//   },
// });

// export async function sendOtpEmail(to, code, purpose) {
//   const isVerify = purpose === "verify";
//   const subject = isVerify ? "Verify your email" : "Reset your password";
//   const title = isVerify ? "Verify your email" : "Reset your password";

//   // dev helper: see the OTP in the terminal even if mail is slow/not configured
//   if (process.env.NODE_ENV !== "production") {
//     console.log(`[DEV] OTP for ${to}: ${code}`);
//   }

//   await transporter.sendMail({
//     from: process.env.MAIL_FROM,
//     to,
//     subject,
//     html: `
//       <div style="font-family:Arial,sans-serif;max-width:420px;margin:auto">
//         <h2>${title}</h2>
//         <p>Your code is:</p>
//         <p style="font-size:32px;font-weight:bold;letter-spacing:6px">${code}</p>
//         <p>This code expires in 10 minutes. If you didn't request it, ignore this email.</p>
//       </div>
//     `,
//   });
// }


export async function sendOtpEmail(to, code, purpose) {
  const isVerify = purpose === "verify";
  const subject = isVerify ? "Verify your email" : "Reset your password";
  const title = subject;

  // dev helper: see the OTP in the terminal even if mail is slow/not configured
  if (process.env.NODE_ENV !== "production") {
    console.log(`[DEV] OTP for ${to}: ${code}`);
  }

  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": process.env.BREVO_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      sender: { name: "iChat", email: process.env.SENDER_EMAIL },
      to: [{ email: to }],
      subject,
      htmlContent: `
        <div style="font-family:Arial,sans-serif;max-width:420px;margin:auto">
          <h2>${title}</h2>
          <p>Your code is:</p>
          <p style="font-size:32px;font-weight:bold;letter-spacing:6px">${code}</p>
          <p>This code expires in 10 minutes. If you didn't request it, ignore this email.</p>
        </div>
      `,
    }),
  });

  if (!res.ok) {
    throw new Error(`Brevo error ${res.status}: ${await res.text()}`);
  }
}