import Link from 'next/link';
import { isAdmin } from '@/lib/auth';
import { listEvents } from '@/lib/db';
import { formatDateTR } from '@/lib/mail';
import { loginAction, logoutAction, createEventAction } from './actions';

export const dynamic = 'force-dynamic';

export default async function AdminPage({ searchParams }) {
  const sp = await searchParams;

  if (!(await isAdmin())) {
    return (
      <div className="container narrow">
        <div className="card">
          <p className="brand">lücev</p>
          <h1 className="mt">Yönetim Girişi</h1>
          {sp?.hata ? <p className="msg-err mt">Şifre hatalı.</p> : null}
          <form action={loginAction}>
            <label>Şifre</label>
            <input type="password" name="password" required autoFocus />
            <button className="btn mt" style={{ marginTop: 16 }}>Giriş</button>
          </form>
        </div>
      </div>
    );
  }

  const events = listEvents();

  return (
    <div className="container">
      <div className="topbar">
        <Link href="/admin" className="brand">lücev</Link>
        <form action={logoutAction}>
          <button className="btn outline small">Çıkış</button>
        </form>
      </div>

      <div className="card">
        <h2>Yeni Etkinlik</h2>
        <form action={createEventAction}>
          <label>Etkinlik adı</label>
          <input name="name" required placeholder="Örn: 2026 Genel Kurul Toplantısı" />
          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ flex: 1 }}>
              <label>Tarih</label>
              <input type="date" name="date" required />
            </div>
            <div style={{ flex: 1 }}>
              <label>Saat</label>
              <input type="time" name="time" required />
            </div>
          </div>
          <label>Yer</label>
          <input name="location" placeholder="Örn: Merkez Konferans Salonu" />
          <label>Açıklama</label>
          <textarea name="description" rows={2} placeholder="Mailde görünecek ek bilgi (isteğe bağlı)" />
          <button className="btn" style={{ marginTop: 16 }}>Oluştur</button>
        </form>
      </div>

      <div className="card">
        <h2>Etkinlikler</h2>
        {events.length === 0 ? (
          <p className="muted">Henüz etkinlik yok.</p>
        ) : (
          <table className="list">
            <thead>
              <tr>
                <th>Etkinlik</th><th>Tarih</th><th>Davetli</th><th>Onay</th><th>Red</th><th></th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id}>
                  <td><strong>{e.name}</strong></td>
                  <td>{formatDateTR(e.starts_at)}</td>
                  <td>{e.invitee_count}</td>
                  <td><span className="pill accepted">{e.accepted_count}</span></td>
                  <td><span className="pill declined">{e.declined_count}</span></td>
                  <td><Link className="btn small" href={`/admin/events/${e.id}`}>Yönet</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
