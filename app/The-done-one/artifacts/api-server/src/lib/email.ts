import nodemailer from "nodemailer";

const SMTP_HOST = process.env.SMTP_HOST;
const SMTP_PORT = Number(process.env.SMTP_PORT ?? "587");
const SMTP_USER = process.env.SMTP_USER;
const SMTP_PASS = process.env.SMTP_PASS;
const SMTP_FROM = process.env.SMTP_FROM ?? "ElhamChat <noreply@elhamchat.app>";
const APP_NAME = "ElhamChat";

function isEmailConfigured(): boolean {
  return !!(SMTP_HOST && SMTP_USER && SMTP_PASS);
}

function createTransporter() {
  if (!isEmailConfigured()) return null;
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_PORT === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
}

export async function sendVerificationEmail(email: string, code: string, displayName: string): Promise<void> {
  const subject = `${APP_NAME} — Verify your email`;
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;background:#0d0d1a;color:#e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#6366f1,#8b5cf6);padding:32px;text-align:center;">
        <h1 style="margin:0;font-size:24px;color:#fff;">⚡ ${APP_NAME}</h1>
      </div>
      <div style="padding:32px;">
        <h2 style="color:#e2e8f0;margin-top:0;">Hi ${displayName}, verify your email</h2>
        <p style="color:#94a3b8;line-height:1.6;">Enter this 6-digit verification code to activate your account:</p>
        <div style="background:#1e1e3a;border:2px solid #6366f1;border-radius:12px;padding:24px;text-align:center;margin:24px 0;">
          <span style="font-size:36px;font-weight:700;letter-spacing:12px;color:#6366f1;">${code}</span>
        </div>
        <p style="color:#64748b;font-size:14px;">This code expires in <strong>10 minutes</strong>. If you didn't create an account, ignore this email.</p>
      </div>
    </div>
  `;

  if (!isEmailConfigured()) {
    console.log(`\n📧 [DEV MODE] Verification email for ${email}\nCode: ${code}\n`);
    return;
  }

  const transporter = createTransporter();
  if (!transporter) return;

  await transporter.sendMail({ from: SMTP_FROM, to: email, subject, html });
}

export async function sendFeedbackEmail(
  fromEmail: string,
  fromName: string,
  subject: string,
  message: string,
): Promise<void> {
  const FEEDBACK_TO = "elhamzaree321@gmail.com";
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;background:#0d0d1a;color:#e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#6366f1,#8b5cf6);padding:28px 32px;text-align:center;">
        <h1 style="margin:0;font-size:22px;color:#fff;">⚡ ${APP_NAME} — User Feedback</h1>
      </div>
      <div style="padding:32px;">
        <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
          <tr><td style="color:#94a3b8;padding:6px 0;width:100px;font-size:14px;">From</td><td style="color:#e2e8f0;font-size:14px;">${fromName} &lt;${fromEmail}&gt;</td></tr>
          <tr><td style="color:#94a3b8;padding:6px 0;font-size:14px;">Subject</td><td style="color:#e2e8f0;font-size:14px;">${subject}</td></tr>
        </table>
        <div style="background:#1e1e3a;border-left:4px solid #6366f1;border-radius:8px;padding:20px;">
          <p style="margin:0;color:#cbd5e1;line-height:1.7;font-size:15px;white-space:pre-wrap;">${message}</p>
        </div>
        <p style="color:#475569;font-size:12px;margin-top:24px;">This feedback was submitted via the ${APP_NAME} app.</p>
      </div>
    </div>
  `;

  if (!isEmailConfigured()) {
    console.log(`\n📩 [DEV MODE] Feedback from ${fromEmail}\nSubject: ${subject}\nMessage: ${message}\n`);
    return;
  }

  const transporter = createTransporter();
  if (!transporter) return;

  await transporter.sendMail({
    from: SMTP_FROM,
    to: FEEDBACK_TO,
    replyTo: fromEmail,
    subject: `[Feedback] ${subject}`,
    html,
  });
}

export async function sendAnnouncementEmail(emails: string[], title: string, content: string): Promise<void> {
  if (!isEmailConfigured()) {
    console.log(`\n📢 [DEV MODE] Announcement email to ${emails.length} users\nTitle: ${title}\n`);
    return;
  }

  const transporter = createTransporter();
  if (!transporter) return;

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;background:#0d0d1a;color:#e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#6366f1,#8b5cf6);padding:32px;text-align:center;">
        <h1 style="margin:0;font-size:24px;color:#fff;">⚡ ${APP_NAME}</h1>
      </div>
      <div style="padding:32px;">
        <h2 style="color:#e2e8f0;margin-top:0;">${title}</h2>
        <p style="color:#94a3b8;line-height:1.6;">${content}</p>
      </div>
    </div>
  `;

  for (const email of emails) {
    await transporter.sendMail({ from: SMTP_FROM, to: email, subject: `${APP_NAME}: ${title}`, html });
  }
}
