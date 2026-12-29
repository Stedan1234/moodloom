// Sends the few emails Moodloom needs: password resets and address checks.
//
// Two ways out. RESEND_API_KEY sends over HTTPS, which works everywhere;
// SMTP_HOST uses a mail server, which some hosts block (Railway does, below
// its Pro plan). With neither, a laptop prints the message in the console, so
// the reset flow still works: copy the link from there. A live server never
// prints it, because the link would let anyone reading the logs into the account.
import crypto from 'crypto';
import { config } from '../config.js';
import { HttpError } from '../lib/errors.js';

export const outbox = []; // last few messages, for the automated tests

const { resendKey, smtp, from, replyTo } = config.mail;

/** Whether a message sent now would reach someone. */
export const mailOn = Boolean(resendKey || smtp.host);

/** Says so plainly when this server can't send email, instead of promising a link. */
export function requireMail(on = mailOn || !config.isProd) {
  if (!on) {
    throw new HttpError(503, 'Moodloom can’t send emails at the moment, so there’s no link on its way. Ask whoever gave you this address for help.', 'MAIL_OFF');
  }
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** One message, as plain text and as a page. `action` is the one thing to press. */
export function compose({ heading, lines, action, after = [] }) {
  const text = [heading, ...lines, ...(action ? [`${action.label}:\n${action.url}`] : []), ...after].join('\n\n');
  const p = (s, style = '') => `<p style="margin:0 0 16px;${style}">${esc(s)}</p>`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:32px 16px;background:#e6e9e4;font:16px/1.55 -apple-system,'Segoe UI',Helvetica,Arial,sans-serif;color:#17211d">
<div style="max-width:460px;margin:0 auto">
<p style="margin:0 0 16px;font-weight:700;font-size:20px;color:#17332d">moodloom</p>
<div style="background:#fcfcfa;border-radius:14px;padding:28px 26px">
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.2">${esc(heading)}</h1>
${lines.map((s) => p(s)).join('\n')}
${action ? `<p style="margin:24px 0"><a href="${esc(action.url)}" style="display:inline-block;background:#17332d;color:#fcfcfa;text-decoration:none;font-weight:600;padding:13px 24px;border-radius:999px">${esc(action.label)}</a></p>
<p style="margin:0 0 16px;font-size:13px;color:#5b655f">If the button does nothing, copy this address into your browser:<br><span style="word-break:break-all">${esc(action.url)}</span></p>` : ''}
${after.map((s) => p(s, 'font-size:14px;color:#5b655f')).join('\n')}
</div></div></body></html>`;
  return { text, html };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Resend's send call. One more try if they're busy or the line drops. */
export async function sendWithResend(message, { key, fetchImpl = fetch, pause = 1500 }) {
  // The same id on both tries, so a retry can't send the message twice.
  const id = crypto.randomUUID();
  for (let attempt = 1; ; attempt++) {
    let res;
    try {
      res = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', 'idempotency-key': id },
        body: JSON.stringify({
          from: message.from,
          to: [message.to],
          subject: message.subject,
          text: message.text,
          ...(message.html ? { html: message.html } : {}),
          ...(message.replyTo ? { reply_to: message.replyTo } : {}),
        }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (err) {
      if (attempt === 1) { await wait(pause); continue; }
      throw new Error(`Couldn't reach Resend: ${err.message}`);
    }
    if (res.ok) return;
    if (attempt === 1 && (res.status === 429 || res.status >= 500)) { await wait(pause); continue; }
    const body = await res.json().catch(() => ({}));
    throw new Error(`Resend said no (${res.status}): ${body.message || 'no reason given'}`);
  }
}

export async function sendMail({ to, subject, text, html }) {
  if (config.isTest) {
    outbox.push({ to, subject, text, html });
    if (outbox.length > 20) outbox.shift();
    return;
  }
  if (resendKey) return sendWithResend({ from, replyTo, to, subject, text, html }, { key: resendKey });
  if (smtp.host) {
    const { default: nodemailer } = await import('nodemailer');
    const transport = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
      connectionTimeout: 10_000,
    });
    await transport.sendMail({ from, replyTo: replyTo || undefined, to, subject, text, html });
    return;
  }
  if (config.isProd) console.warn('[mailer] No email service is set up, so a message was not sent.');
  else console.log(`\n[mailer] No email service is set up. Would send:\n  To: ${to}\n  Subject: ${subject}\n\n${text}\n`);
}
