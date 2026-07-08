import nodemailer from 'nodemailer';
import * as aws from '@aws-sdk/client-ses';
import QRCode from 'qrcode';
import { logMail, ensureTicket } from './db';

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const DRY_RUN = process.env.MAIL_DRY_RUN === '1';

function transporter() {
  // MAIL_PROVIDER=ses ise Amazon SES (HTTPS API) ile gönderir — SMTP portu gerekmez.
  if (process.env.MAIL_PROVIDER === 'ses') {
    const ses = new aws.SES({ region: process.env.AWS_REGION || 'eu-central-1' });
    return nodemailer.createTransport({ SES: { ses, aws } });
  }
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });
}

export function formatDateTR(iso) {
  return new Date(iso).toLocaleString('tr-TR', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: 'Europe/Istanbul',
  });
}

async function deliver(invitee, type, message) {
  if (DRY_RUN) {
    console.log(`[DRY RUN] ${type} maili -> ${invitee.email}: ${message.subject}`);
    logMail(invitee.id, type, 'dry_run');
    return { ok: true, dryRun: true };
  }
  try {
    await transporter().sendMail({ from: process.env.MAIL_FROM, ...message });
    logMail(invitee.id, type, 'sent');
    return { ok: true };
  } catch (err) {
    logMail(invitee.id, type, 'failed', String(err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
}

const wrap = (inner) => `
  <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#1a1a2e">
    <div style="border:1px solid #e2e2ef;border-radius:12px;padding:32px">
      ${inner}
      <hr style="border:none;border-top:1px solid #e2e2ef;margin:24px 0">
      <p style="font-size:12px;color:#888">Bu mail Lücev davet sistemi tarafından gönderilmiştir.</p>
    </div>
  </div>`;

export async function sendInviteMail(event, invitee) {
  const rsvpUrl = `${BASE_URL}/rsvp/${invitee.token}`;
  const html = wrap(`
    <h2 style="margin-top:0">Davetlisiniz: ${event.name}</h2>
    <p>Sayın <strong>${invitee.name}</strong>,</p>
    <p><strong>${event.name}</strong> etkinliğine davetlisiniz.</p>
    <table style="font-size:14px;line-height:1.8">
      <tr><td style="padding-right:12px"><strong>Tarih / Saat</strong></td><td>${formatDateTR(event.starts_at)}</td></tr>
      ${event.location ? `<tr><td style="padding-right:12px"><strong>Yer</strong></td><td>${event.location}</td></tr>` : ''}
    </table>
    ${event.description ? `<p style="font-size:14px">${event.description}</p>` : ''}
    <p>Lütfen katılım durumunuzu aşağıdaki bağlantıdan bildiriniz:</p>
    <p style="text-align:center;margin:28px 0">
      <a href="${rsvpUrl}" style="background:#4f46e5;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:bold">
        Katılım Durumumu Bildir
      </a>
    </p>
    <p style="font-size:12px;color:#888">Bağlantı açılmazsa: ${rsvpUrl}</p>
  `);
  return deliver(invitee, 'invite', {
    to: invitee.email,
    subject: `Davet: ${event.name} — ${formatDateTR(event.starts_at)}`,
    html,
  });
}

export async function sendTicketMail(event, invitee) {
  const ticket = ensureTicket(invitee.id);
  const qrPng = await QRCode.toBuffer(ticket.code, { width: 360, margin: 2 });
  const html = wrap(`
    <h2 style="margin-top:0">Giriş Biletiniz: ${event.name}</h2>
    <p>Sayın <strong>${invitee.name}</strong>,</p>
    <p>Katılım onayınız alınmıştır. Aşağıdaki QR kodu etkinlik girişinde okutunuz.</p>
    <table style="font-size:14px;line-height:1.8">
      <tr><td style="padding-right:12px"><strong>Tarih / Saat</strong></td><td>${formatDateTR(event.starts_at)}</td></tr>
      ${event.location ? `<tr><td style="padding-right:12px"><strong>Yer</strong></td><td>${event.location}</td></tr>` : ''}
    </table>
    <p style="text-align:center;margin:24px 0">
      <img src="cid:ticketqr" alt="QR Bilet" width="240" height="240" style="border:1px solid #e2e2ef;border-radius:8px">
    </p>
    <p style="text-align:center;font-family:monospace;font-size:13px;color:#555">${ticket.code}</p>
  `);
  return deliver(invitee, 'ticket', {
    to: invitee.email,
    subject: `Giriş Biletiniz: ${event.name}`,
    html,
    attachments: [{ filename: 'bilet-qr.png', content: qrPng, cid: 'ticketqr' }],
  });
}
