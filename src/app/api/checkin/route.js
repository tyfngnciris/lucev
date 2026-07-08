import { NextResponse } from 'next/server';
import { checkInTicket, getTicketByCode } from '@/lib/db';

export const dynamic = 'force-dynamic';

function authorized(req) {
  const key = req.headers.get('x-api-key');
  return key && key === process.env.CHECKIN_API_KEY;
}

// GET /api/checkin?code=LCV-XXXX  -> bileti sorgula (check-in yapmaz)
export async function GET(req) {
  if (!authorized(req)) {
    return NextResponse.json({ result: 'unauthorized' }, { status: 401 });
  }
  const code = new URL(req.url).searchParams.get('code');
  const t = code ? getTicketByCode(code) : null;
  if (!t) return NextResponse.json({ result: 'invalid' }, { status: 404 });
  return NextResponse.json({
    result: 'found',
    name: t.name,
    event: t.event_name,
    starts_at: t.starts_at,
    checked_in_at: t.checked_in_at,
  });
}

// POST /api/checkin  { "code": "LCV-XXXX" }  -> check-in yap
export async function POST(req) {
  if (!authorized(req)) {
    return NextResponse.json({ result: 'unauthorized' }, { status: 401 });
  }
  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ result: 'bad_request' }, { status: 400 });
  }
  const { result, ticket } = checkInTicket((body?.code || '').trim());

  if (result === 'invalid') {
    return NextResponse.json({ result: 'invalid' }, { status: 404 });
  }
  const payload = {
    result, // ok | already_checked_in
    name: ticket.name,
    event: ticket.event_name,
    checked_in_at: ticket.checked_in_at,
  };
  return NextResponse.json(payload, { status: result === 'ok' ? 200 : 409 });
}
