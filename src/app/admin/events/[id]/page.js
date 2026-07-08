import Link from 'next/link';
import { redirect } from 'next/navigation';
import { isAdmin } from '@/lib/auth';
import { getEvent, listInvitees, listMailLog } from '@/lib/db';
import { formatDateTR } from '@/lib/mail';
import {
  logoutAction, addInviteeAction, bulkAddAction, deleteInviteeAction,
  sendInviteAction, sendTicketAction, sendAllInvitesAction, resendPendingAction,
} from '../../actions';

export const dynamic = 'force-dynamic';

const STATUS_TR = { pending: 'Bekliyor', accepted: 'Katılacak', declined: 'Katılmayacak' };

export default async function EventPage({ params }) {
  if (!(await isAdmin())) redirect('/admin');
  const { id } = await params;
  const event = getEvent(Number(id));
  if (!event) redirect('/admin');

  const invitees = listInvitees(event.id);
  const mailLog = listMailLog(event.id);
  const counts = {
    total: invitees.length,
    accepted: invitees.filter((i) => i.status === 'accepted').length,
    declined: invitees.filter((i) => i.status === 'declined').length,
    pending: invitees.filter((i) => i.status === 'pending').length,
    notMailed: invitees.filter((i) => i.invite_mail_count === 0).length,
    checkedIn: invitees.filter((i) => i.checked_in_at).length,
  };

  return (
    <div className="container">
      <div className="topbar">
        <Link href="/admin" className="brand">lücev</Link>
        <div className="actions">
          <Link href="/admin" className="btn outline small">← Etkinlikler</Link>
          <form action={logoutAction}><button className="btn outline small">Çıkış</button></form>
        </div>
      </div>

      <div className="card">
        <h1>{event.name}</h1>
        <p className="muted">
          {formatDateTR(event.starts_at)}
          {event.location ? ` · ${event.location}` : ''}
        </p>
        {event.description ? <p className="mt muted">{event.description}</p> : null}
      </div>

      <div className="stats">
        <div className="stat"><b>{counts.total}</b><span className="muted">Davetli</span></div>
        <div className="stat"><b style={{ color: 'var(--green)' }}>{counts.accepted}</b><span className="muted">Katılacak</span></div>
        <div className="stat"><b style={{ color: 'var(--red)' }}>{counts.declined}</b><span className="muted">Katılmayacak</span></div>
        <div className="stat"><b style={{ color: 'var(--amber)' }}>{counts.pending}</b><span className="muted">Yanıt bekleniyor</span></div>
        <div className="stat"><b style={{ color: 'var(--brand)' }}>{counts.checkedIn}</b><span className="muted">Giriş yaptı</span></div>
      </div>

      <div className="card">
        <h2>Toplu Mail İşlemleri</h2>
        <div className="actions">
          <form action={sendAllInvitesAction}>
            <input type="hidden" name="eventId" value={event.id} />
            <button className="btn" disabled={counts.notMailed === 0}>
              Davet maili gönder ({counts.notMailed} kişi)
            </button>
          </form>
          <form action={resendPendingAction}>
            <input type="hidden" name="eventId" value={event.id} />
            <button className="btn outline" disabled={counts.pending === 0}>
              Yanıt vermeyenlere tekrar gönder ({counts.pending} kişi)
            </button>
          </form>
        </div>
        <p className="muted mt">
          "Davet maili gönder" yalnızca daha önce mail almamış davetlilere gönderir.
          Katılım onayı verenlere QR biletli mail otomatik gider.
        </p>
      </div>

      <div className="card">
        <h2>Davetli Ekle</h2>
        <form action={addInviteeAction} style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <input type="hidden" name="eventId" value={event.id} />
          <div style={{ flex: 2, minWidth: 180 }}>
            <label>Ad Soyad</label>
            <input name="name" required />
          </div>
          <div style={{ flex: 2, minWidth: 180 }}>
            <label>E-posta</label>
            <input type="email" name="email" required />
          </div>
          <button className="btn">Ekle</button>
        </form>

        <form action={bulkAddAction} className="mt">
          <input type="hidden" name="eventId" value={event.id} />
          <label>Toplu ekle — her satıra bir kişi: Ad Soyad, eposta@adres.com</label>
          <textarea name="bulk" rows={4} placeholder={'Ayşe Yılmaz, ayse@ornek.com\nMehmet Demir; mehmet@ornek.com'} />
          <button className="btn outline" style={{ marginTop: 8 }}>Toplu Ekle</button>
        </form>
      </div>

      <div className="card">
        <h2>Davetliler</h2>
        {invitees.length === 0 ? (
          <p className="muted">Henüz davetli eklenmedi.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="list">
              <thead>
                <tr>
                  <th>Ad Soyad</th><th>E-posta</th><th>Durum</th><th>Davet</th><th>Bilet</th><th>Giriş</th><th>İşlem</th>
                </tr>
              </thead>
              <tbody>
                {invitees.map((i) => (
                  <tr key={i.id}>
                    <td><strong>{i.name}</strong></td>
                    <td>{i.email}</td>
                    <td><span className={`pill ${i.status}`}>{STATUS_TR[i.status]}</span></td>
                    <td className="muted">{i.invite_mail_count > 0 ? `${i.invite_mail_count}× gönderildi` : '—'}</td>
                    <td className="muted">{i.ticket_mail_count > 0 ? `${i.ticket_mail_count}× gönderildi` : '—'}</td>
                    <td>{i.checked_in_at ? <span className="pill checked">✓ Girdi</span> : '—'}</td>
                    <td>
                      <div className="actions">
                        <form action={sendInviteAction}>
                          <input type="hidden" name="inviteeId" value={i.id} />
                          <button className="btn small outline" title="Davet mailini (tekrar) gönder">
                            {i.invite_mail_count > 0 ? 'Daveti tekrar gönder' : 'Davet gönder'}
                          </button>
                        </form>
                        {i.status === 'accepted' ? (
                          <form action={sendTicketAction}>
                            <input type="hidden" name="inviteeId" value={i.id} />
                            <button className="btn small outline" title="QR biletli maili (tekrar) gönder">Bileti gönder</button>
                          </form>
                        ) : null}
                        <form action={deleteInviteeAction}>
                          <input type="hidden" name="inviteeId" value={i.id} />
                          <button className="btn small red" title="Davetliyi sil">Sil</button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <h2>Mail Geçmişi</h2>
        {mailLog.length === 0 ? (
          <p className="muted">Henüz mail gönderilmedi.</p>
        ) : (
          <table className="list">
            <thead>
              <tr><th>Zaman (UTC)</th><th>Kişi</th><th>Tür</th><th>Sonuç</th></tr>
            </thead>
            <tbody>
              {mailLog.map((m) => (
                <tr key={m.id}>
                  <td className="muted">{m.sent_at}</td>
                  <td>{m.name} <span className="muted">({m.email})</span></td>
                  <td>{m.type === 'invite' ? 'Davet' : 'QR Bilet'}</td>
                  <td>
                    {m.status === 'sent' ? <span className="msg-ok">Gönderildi</span>
                      : m.status === 'dry_run' ? <span className="muted">Test (gönderilmedi)</span>
                      : <span className="msg-err" title={m.error}>Hata</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
