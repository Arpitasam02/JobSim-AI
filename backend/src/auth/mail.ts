import { environment } from '../config.js';

/**
 * Transactional email adapter.
 *
 * Uses Resend's HTTP API (https://resend.com) — one POST, no SDK, works from a
 * container with no mail daemon. Set RESEND_API_KEY and MAIL_FROM to enable it.
 *
 * When it is not configured, `deliver` is a no-op that reports `{ delivered:
 * false }` instead of throwing: every caller already has a fallback (return the
 * link in the response), and a signup must never fail because mail is down.
 */

type MailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

export type DeliveryResult = { delivered: boolean; reason?: string };

export async function deliver(message: MailMessage): Promise<DeliveryResult> {
  const apiKey = environment.RESEND_API_KEY;
  const from = environment.MAIL_FROM;
  if (!apiKey || !from) return { delivered: false, reason: 'not_configured' };

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      console.error('Email delivery failed', { status: response.status, detail: detail.slice(0, 300) });
      return { delivered: false, reason: `provider_${response.status}` };
    }
    return { delivered: true };
  } catch (error) {
    console.error('Email delivery threw', error instanceof Error ? error.message : error);
    return { delivered: false, reason: 'network' };
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] ?? character);
}

function layout(heading: string, body: string, link: string, label: string): string {
  return [
    `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:520px;margin:0 auto;padding:28px;color:#1a1a1a">`,
    `<h2 style="margin:0 0 12px">${escapeHtml(heading)}</h2>`,
    `<p style="margin:0 0 20px;line-height:1.55">${escapeHtml(body)}</p>`,
    `<p style="margin:0 0 24px"><a href="${escapeHtml(link)}" style="background:#1f5eff;color:#fff;padding:11px 18px;border-radius:8px;text-decoration:none;display:inline-block">${escapeHtml(label)}</a></p>`,
    `<p style="margin:0;font-size:12px;color:#666">If the button does not work, paste this link into your browser:<br>${escapeHtml(link)}</p>`,
    `<p style="margin:20px 0 0;font-size:12px;color:#666">If you did not request this, you can ignore this email.</p>`,
    `</div>`,
  ].join('');
}

/** Absolute link into the SPA; FRONTEND_URL is the app origin. */
export function appLink(path: string, params: Record<string, string>): string {
  const url = new URL(path, environment.FRONTEND_URL);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url.toString();
}

export function verificationEmail(name: string, link: string): MailMessage & { to: string } {
  return {
    to: '',
    subject: 'Verify your PlacePrep email',
    text: `Hi ${name},\n\nConfirm your email address to finish setting up your PlacePrep account:\n${link}\n\nThis link expires in 24 hours.`,
    html: layout('Confirm your email', `Hi ${name}, confirm this address to finish setting up your PlacePrep account. The link expires in 24 hours.`, link, 'Verify email'),
  };
}

export function resetEmail(link: string): MailMessage & { to: string } {
  return {
    to: '',
    subject: 'Reset your PlacePrep password',
    text: `Someone asked to reset the password for this PlacePrep account.\n\nChoose a new password here:\n${link}\n\nThis link expires in 60 minutes. If this was not you, ignore this email.`,
    html: layout('Reset your password', 'Someone asked to reset the password for this PlacePrep account. The link expires in 60 minutes. If this was not you, ignore this email.', link, 'Choose a new password'),
  };
}
