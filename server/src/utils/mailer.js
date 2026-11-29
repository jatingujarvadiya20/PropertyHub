'use strict';

const nodemailer = require('nodemailer');
const env = require('../config/env');
const logger = require('./logger');

let transporter = null;

if (env.integrations.email) {
  const options = {
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.secure,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    tls: { minVersion: 'TLSv1.2' },
  };
  if (env.smtp.auth) options.auth = { user: env.smtp.user, pass: env.smtp.pass };
  transporter = nodemailer.createTransport(options);
}

const wrap = (title, body, cta) => `
<div style="background:#f5f7fb;padding:32px 16px;font-family:Inter,Segoe UI,Arial,sans-serif">
  <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;border:1px solid #e6eaf2">
    <div style="background:#0b1220;padding:22px 28px;color:#fff;font-size:20px;font-weight:700">
      Property<span style="color:#60a5fa">Hub</span>
    </div>
    <div style="padding:28px;color:#1e293b;font-size:15px;line-height:1.65">
      <h1 style="font-size:20px;margin:0 0 16px">${title}</h1>
      ${body}
      ${cta ? `<p style="margin:26px 0 8px"><a href="${cta.url}" style="background:#2563eb;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:600;display:inline-block">${cta.label}</a></p><p style="color:#64748b;font-size:12px;word-break:break-all">${cta.url}</p>` : ''}
    </div>
    <div style="padding:18px 28px;background:#f8fafc;color:#64748b;font-size:12px">
      PropertyHub – Smart Real Estate &amp; Rental Ecosystem. This is an automated message.
    </div>
  </div>
</div>`;

/**
 * Send an email. In development without SMTP the message is logged so the
 * flow can still be inspected locally.
 */
async function sendEmail({ to, subject, html, text }) {
  if (!transporter) {
    logger.info(`[email:dev] To: ${to} | ${subject}`);
    logger.debug(html || text || '');
    return { delivered: false, mode: 'log' };
  }
  try {
    const info = await transporter.sendMail({
      from: env.smtp.from,
      to,
      subject,
      html,
      text: text || undefined,
    });
    return { delivered: true, mode: 'smtp', messageId: info.messageId };
  } catch (err) {
    logger.error(`[email] SMTP delivery failed: ${err.message}`);
    if (env.isProd) throw err;
    // Keep development flows inspectable if credentials or network fail.
    logger.warn(`[email:dev] Falling back to logged message for ${to}`);
    return { delivered: false, mode: 'log' };
  }
}

async function sendVerificationEmail(user, token) {
  const url = `${env.clientUrl}/verify-email?token=${token}`;
  await sendEmail({
    to: user.email,
    subject: 'Verify your PropertyHub email',
    html: wrap(
      `Welcome, ${user.name.split(' ')[0]}!`,
      `<p>Thanks for joining PropertyHub. Please confirm your email address to activate your account.</p><p style="color:#64748b">This link expires in 24 hours.</p>`,
      { url, label: 'Verify my email' }
    ),
  });
  return url;
}

async function sendPasswordResetOtp(user, otp) {
  return sendEmail({
    to: user.email,
    subject: 'Your PropertyHub password reset code',
    text: `Your PropertyHub password reset code is ${otp}. It expires in 10 minutes. If you did not request this, ignore this email.`,
    html: wrap(
      'Password reset code',
      `<p>We received a request to reset the password for <strong>${user.email}</strong>.</p>
       <p style="margin:24px 0;font-size:14px;color:#475569">Enter this 6-digit code on the password reset page:</p>
       <div style="margin:18px 0;padding:18px;border:1px dashed #93c5fd;border-radius:12px;background:#eff6ff;text-align:center">
         <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#1d4ed8">${otp}</span>
       </div>
       <p style="color:#64748b">The code expires in 10 minutes. If you didn't request this, you can safely ignore this email.</p>`
    ),
  });
}

async function sendRentReminderEmail(user, { propertyTitle, amount, dueDate }) {
  await sendEmail({
    to: user.email,
    subject: `Rent reminder – ${propertyTitle}`,
    html: wrap(
      'Upcoming rent payment',
      `<p>Your rent of <strong>₹${Number(amount).toLocaleString('en-IN')}</strong> for <strong>${propertyTitle}</strong> is due on <strong>${new Date(dueDate).toLocaleDateString('en-IN')}</strong>.</p><p>Pay securely from your PropertyHub customer dashboard.</p>`,
      { url: `${env.clientUrl}/dashboard/payments`, label: 'Pay rent' }
    ),
  });
}

module.exports = {
  sendEmail,
  sendVerificationEmail,
  sendPasswordResetOtp,
  sendRentReminderEmail,
  wrap,
};
