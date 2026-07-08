'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  createEvent, getEvent, addInvitee, getInvitee, deleteInvitee, listInvitees,
} from '@/lib/db';
import { sendInviteMail, sendTicketMail } from '@/lib/mail';
import { isAdmin, login, logout } from '@/lib/auth';

async function guard() {
  if (!(await isAdmin())) redirect('/admin');
}

export async function loginAction(formData) {
  const ok = await login(formData.get('password'));
  revalidatePath('/admin');
  if (!ok) redirect('/admin?hata=1');
}

export async function logoutAction() {
  await logout();
  redirect('/admin');
}

export async function createEventAction(formData) {
  await guard();
  const name = (formData.get('name') || '').toString().trim();
  const starts_at = `${formData.get('date')}T${formData.get('time')}`;
  if (!name || !formData.get('date') || !formData.get('time')) return;
  const r = createEvent({
    name,
    description: (formData.get('description') || '').toString().trim(),
    location: (formData.get('location') || '').toString().trim(),
    starts_at,
  });
  redirect(`/admin/events/${r.lastInsertRowid}`);
}

export async function addInviteeAction(formData) {
  await guard();
  const eventId = Number(formData.get('eventId'));
  const name = (formData.get('name') || '').toString().trim();
  const email = (formData.get('email') || '').toString().trim();
  if (name && email.includes('@')) addInvitee(eventId, name, email);
  revalidatePath(`/admin/events/${eventId}`);
}

// Toplu ekleme: her satır "Ad Soyad, email" veya "Ad Soyad;email" ya da CSV
export async function bulkAddAction(formData) {
  await guard();
  const eventId = Number(formData.get('eventId'));
  const lines = (formData.get('bulk') || '').toString().split('\n');
  let added = 0;
  for (const line of lines) {
    const parts = line.split(/[;,\t]/).map((s) => s.trim()).filter(Boolean);
    if (parts.length < 2) continue;
    const email = parts.find((p) => p.includes('@'));
    const name = parts.filter((p) => p !== email).join(' ');
    if (name && email) {
      const r = addInvitee(eventId, name, email);
      if (r.changes > 0) added++;
    }
  }
  revalidatePath(`/admin/events/${eventId}`);
}

export async function deleteInviteeAction(formData) {
  await guard();
  const inv = getInvitee(Number(formData.get('inviteeId')));
  if (inv) {
    deleteInvitee(inv.id);
    revalidatePath(`/admin/events/${inv.event_id}`);
  }
}

export async function sendInviteAction(formData) {
  await guard();
  const inv = getInvitee(Number(formData.get('inviteeId')));
  if (!inv) return;
  await sendInviteMail(getEvent(inv.event_id), inv);
  revalidatePath(`/admin/events/${inv.event_id}`);
}

export async function sendTicketAction(formData) {
  await guard();
  const inv = getInvitee(Number(formData.get('inviteeId')));
  if (!inv || inv.status !== 'accepted') return;
  await sendTicketMail(getEvent(inv.event_id), inv);
  revalidatePath(`/admin/events/${inv.event_id}`);
}

// Davet maili gitmemiş herkese gönder
export async function sendAllInvitesAction(formData) {
  await guard();
  const eventId = Number(formData.get('eventId'));
  const event = getEvent(eventId);
  const invitees = listInvitees(eventId).filter((i) => i.invite_mail_count === 0);
  for (const inv of invitees) {
    await sendInviteMail(event, inv);
  }
  revalidatePath(`/admin/events/${eventId}`);
}

// Henüz yanıt vermeyenlere hatırlatma (davet mailini tekrar gönder)
export async function resendPendingAction(formData) {
  await guard();
  const eventId = Number(formData.get('eventId'));
  const event = getEvent(eventId);
  const invitees = listInvitees(eventId).filter((i) => i.status === 'pending');
  for (const inv of invitees) {
    await sendInviteMail(event, inv);
  }
  revalidatePath(`/admin/events/${eventId}`);
}
