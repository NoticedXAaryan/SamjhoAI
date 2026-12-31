import { NextRequest, NextResponse } from 'next/server';
import { checkWaiting } from '@/server/admission';
import { getPerson } from '@/server/participant';
import { RoomNameSchema } from '@/shared/validation';

export const dynamic = 'force-dynamic';

/** Polled by somebody in the waiting room. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ roomName: string }> }) {
  const parsed = RoomNameSchema.safeParse((await params).roomName);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid meeting link.' }, { status: 400 });

  const person = await getPerson(parsed.data);
  if (!person) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const status = await checkWaiting(parsed.data, person.id);
  return NextResponse.json({ status }, { headers: { 'Cache-Control': 'no-store' } });
}
