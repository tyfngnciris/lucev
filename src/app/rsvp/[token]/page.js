import { getInviteeByToken, getEvent, setInviteeStatus } from '@/lib/db';
import { sendTicketMail, formatDateTR } from '@/lib/mail';
import { revalidatePath } from 'next/cache';

export const dynamic = 'force-dynamic';

async function respond(formData) {
  'use server';
  const token = formData.get('token');
  const answer = formData.get('answer'); // accepted | declined
  const invitee = getInviteeByToken(token);
  if (!invitee || !['accepted', 'declined'].includes(answer)) return;
  setInviteeStatus(invitee.id, answer);
  if (answer === 'accepted') {
    const event = getEvent(invitee.event_id);
    await sendTicketMail(event, { ...invitee, status: 'accepted' });
  }
  revalidatePath(`/rsvp/${token}`);
}

export default async function RsvpPage({ params }) {
  const { token } = await params;
  const invitee = getInviteeByToken(token);

  if (!invitee) {
    return (
      <div className="container narrow">
        <div className="card center">
          <h1>Geçersiz bağlantı</h1>
          <p className="muted mt">Bu davet bağlantısı geçerli değil. Lütfen mailinizdeki bağlantıyı kontrol ediniz.</p>
        </div>
      </div>
    );
  }

  const event = getEvent(invitee.event_id);

  return (
    <div className="container narrow">
      <div className="card">
        <p className="brand">lücev</p>
        <h1 className="mt">{event.name}</h1>
        <p className="muted">
          {formatDateTR(event.starts_at)}
          {event.location ? ` · ${event.location}` : ''}
        </p>
        {event.description ? <p className="mt">{event.description}</p> : null}

        <hr className="mt" style={{ border: 'none', borderTop: '1px solid var(--line)' }} />

        <p className="mt">Sayın <strong>{invitee.name}</strong>,</p>

        {invitee.status === 'pending' ? (
          <>
            <p className="mt">Katılım durumunuzu bildiriniz:</p>
            <form action={respond} className="actions mt">
              <input type="hidden" name="token" value={token} />
              <button className="btn green" name="answer" value="accepted">Katılacağım</button>
              <button className="btn red" name="answer" value="declined">Katılamayacağım</button>
            </form>
          </>
        ) : invitee.status === 'accepted' ? (
          <>
            <p className="mt msg-ok">✓ Katılımınız onaylandı.</p>
            <p className="muted mt">QR kodlu giriş biletiniz e-posta adresinize gönderildi. Etkinlik girişinde QR kodu okutunuz.</p>
            <form action={respond} className="mt">
              <input type="hidden" name="token" value={token} />
              <button className="btn outline small" name="answer" value="declined">Vazgeçtim, katılamayacağım</button>
            </form>
          </>
        ) : (
          <>
            <p className="mt msg-err">Katılamayacağınızı bildirdiniz.</p>
            <p className="muted mt">Fikriniz değişirse aşağıdan güncelleyebilirsiniz.</p>
            <form action={respond} className="mt">
              <input type="hidden" name="token" value={token} />
              <button className="btn green small" name="answer" value="accepted">Katılacağım</button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
