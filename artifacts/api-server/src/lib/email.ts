import nodemailer from "nodemailer";

const SMTP_HOST = "smtp.gmail.com";
const SMTP_PORT = 587;
const SMTP_USER = "elhamzaree95@gmail.com";
const SMTP_PASS = (process.env.SMTP_PASS ?? "").replace(/ /g, "");
const SMTP_FROM = `ElhamChat <${SMTP_USER}>`;
const APP_NAME = "ElhamChat";

function isEmailConfigured(): boolean {
  return SMTP_PASS.length === 16;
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

export async function sendPasswordResetEmail(email: string, resetUrl: string, displayName: string): Promise<void> {
  const subject = `${APP_NAME} — Reset your password`;
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;background:#0d0d1a;color:#e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#6366f1,#8b5cf6);padding:32px;text-align:center;">
        <h1 style="margin:0;font-size:24px;color:#fff;">⚡ ${APP_NAME}</h1>
      </div>
      <div style="padding:32px;">
        <h2 style="color:#e2e8f0;margin-top:0;">Hi ${displayName}, reset your password</h2>
        <p style="color:#94a3b8;line-height:1.6;">Click the button below to set a new password. This link expires in <strong>1 hour</strong>.</p>
        <div style="text-align:center;margin:28px 0;">
          <a href="${resetUrl}" style="display:inline-block;background:linear-gradient(135deg,#6366f1,#8b5cf6);color:#fff;text-decoration:none;padding:14px 32px;border-radius:10px;font-weight:600;font-size:16px;">Reset Password</a>
        </div>
        <p style="color:#64748b;font-size:13px;">If you didn't request a password reset, you can safely ignore this email. Your password won't change.</p>
        <p style="color:#475569;font-size:12px;word-break:break-all;">Or copy this link: ${resetUrl}</p>
      </div>
    </div>
  `;

  if (!isEmailConfigured()) {
    console.log(`\n🔑 [DEV MODE] Password reset email for ${email}\nReset URL: ${resetUrl}\n`);
    return;
  }

  const transporter = createTransporter();
  if (!transporter) return;

  await transporter.sendMail({ from: SMTP_FROM, to: email, subject, html });
}

export async function sendChangePasswordEmail(email: string, code: string, displayName: string): Promise<void> {
  const subject = `${APP_NAME} — Change Password Code`;
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;background:#0d0d1a;color:#e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#6366f1,#8b5cf6);padding:32px;text-align:center;">
        <h1 style="margin:0;font-size:24px;color:#fff;">⚡ ${APP_NAME}</h1>
      </div>
      <div style="padding:32px;">
        <h2 style="color:#e2e8f0;margin-top:0;">Hi ${displayName}, here's your code</h2>
        <p style="color:#94a3b8;line-height:1.6;">Enter this 6-digit code to verify your identity and change your password:</p>
        <div style="background:#1e1e3a;border:2px solid #6366f1;border-radius:12px;padding:24px;text-align:center;margin:24px 0;">
          <span style="font-size:36px;font-weight:700;letter-spacing:12px;color:#6366f1;">${code}</span>
        </div>
        <p style="color:#64748b;font-size:14px;">This code expires in <strong>10 minutes</strong>. If you didn't request a password change, you can safely ignore this email.</p>
      </div>
    </div>
  `;

  if (!isEmailConfigured()) {
    console.log(`\n🔐 [DEV MODE] Change password email for ${email}\nCode: ${code}\n`);
    return;
  }

  const transporter = createTransporter();
  if (!transporter) return;

  await transporter.sendMail({ from: SMTP_FROM, to: email, subject, html });
}

export async function sendAppealNotificationEmail(adminEmail: string, userEmail: string, username: string, letter: string): Promise<void> {
  const subject = `${APP_NAME} — Appeal from banned user @${username}`;
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;background:#0d0d1a;color:#e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#ef4444,#dc2626);padding:28px 32px;text-align:center;">
        <h1 style="margin:0;font-size:22px;color:#fff;">⚡ ${APP_NAME} — Ban Appeal</h1>
      </div>
      <div style="padding:32px;">
        <p style="color:#94a3b8;">A banned user has submitted an appeal letter:</p>
        <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
          <tr><td style="color:#94a3b8;padding:6px 0;width:100px;font-size:14px;">From</td><td style="color:#e2e8f0;font-size:14px;">@${username} (${userEmail})</td></tr>
        </table>
        <div style="background:#1e1e3a;border-left:4px solid #ef4444;border-radius:8px;padding:20px;">
          <p style="margin:0;color:#cbd5e1;line-height:1.7;font-size:15px;white-space:pre-wrap;">${letter}</p>
        </div>
        <p style="color:#475569;font-size:12px;margin-top:24px;">Review this appeal in the Admin Panel → Appeals tab.</p>
      </div>
    </div>
  `;

  if (!isEmailConfigured()) {
    console.log(`\n📬 [DEV MODE] Appeal from @${username} (${userEmail})\nLetter: ${letter}\n`);
    return;
  }

  const transporter = createTransporter();
  if (!transporter) return;

  await transporter.sendMail({ from: SMTP_FROM, to: adminEmail, subject, html });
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
