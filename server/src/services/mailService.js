import nodemailer from 'nodemailer'
import { env } from '../config/env.js'

let transporter = null

function isSmtpConfigured() {
  return Boolean(env.smtpHost && env.smtpUser && env.smtpPass)
}

function getTransporter() {
  if (!isSmtpConfigured()) return null
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpSecure,
      auth: {
        user: env.smtpUser,
        pass: env.smtpPass,
      },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 12000,
    })
  }
  return transporter
}

export function wrapEmailHtml({ title, greeting, bodyHtml, ctaLabel, ctaUrl, footerNote }) {
  const button = ctaUrl
    ? `<p style="margin:28px 0"><a href="${ctaUrl}" style="background:#0f766e;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:600;display:inline-block">${ctaLabel || 'Open CarePilot'}</a></p>`
    : ''
  return `<!doctype html>
<html><body style="margin:0;padding:0;background:#eef2f7;font-family:Segoe UI,Arial,sans-serif;color:#0f172a">
  <div style="max-width:560px;margin:24px auto;background:#fff;border-radius:16px;overflow:hidden;border:1px solid #cbd5e1">
    <div style="background:#0f766e;color:#fff;padding:18px 24px;font-size:20px;font-weight:700">CarePilot AI</div>
    <div style="padding:24px">
      <h1 style="margin:0 0 12px;font-size:20px">${title || 'CarePilot'}</h1>
      <p style="margin:0 0 12px;color:#334155">${greeting || 'Hello,'}</p>
      <div style="color:#1e293b;line-height:1.55">${bodyHtml || ''}</div>
      ${button}
      <p style="margin:24px 0 0;font-size:12px;color:#64748b">${footerNote || 'This message was sent by CarePilot. Not a medical diagnosis.'}</p>
    </div>
  </div>
</body></html>`
}

/**
 * Send an email. When SMTP is not configured, logs preview and returns mocked success
 * so local demos still work.
 */
export async function sendMail({ to, subject, text, html }) {
  const from = env.smtpFrom || env.adminEmail || env.smtpUser || 'CarePilot <noreply@carepilot.local>'
  const payload = {
    from,
    to,
    subject: subject || '[CarePilot]',
    text: text || '',
    html: html || undefined,
  }

  if (!to) {
    return { sent: false, mocked: true, reason: 'missing_recipient' }
  }

  const tx = getTransporter()
  if (!tx) {
    if (env.appDebug) {
      console.log('[mail:mock]', {
        to: payload.to,
        subject: payload.subject,
        text: String(payload.text || '').slice(0, 280),
      })
    }
    return {
      sent: false,
      mocked: true,
      reason: 'smtp_not_configured',
      preview: { to: payload.to, subject: payload.subject, text: payload.text },
    }
  }

  try {
    const info = await tx.sendMail(payload)
    return {
      sent: true,
      mocked: false,
      messageId: info.messageId,
      preview: { to: payload.to, subject: payload.subject },
    }
  } catch (err) {
    console.error('[mail:error]', err?.message || err)
    return {
      sent: false,
      mocked: false,
      error: err?.message || 'SMTP send failed',
      preview: { to: payload.to, subject: payload.subject },
    }
  }
}

export function appUrl(path = '/') {
  const base = String(env.clientOrigin || 'http://localhost:5180').replace(/\/$/, '')
  const p = path.startsWith('/') ? path : `/${path}`
  return `${base}${p}`
}

export function mailStatus() {
  return {
    smtp_configured: isSmtpConfigured(),
    from: env.smtpFrom || env.adminEmail || null,
    admin_email: env.adminEmail,
  }
}
