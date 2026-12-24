import { getReview, pieceChannel } from '@aprova/server';
import { route } from '@/lib/api';
import { db } from '@/lib/auth';
import { eventos } from '@/lib/eventos';

export const dynamic = 'force-dynamic';
export const GET = route<{ versao: string }>(async ({ req, params, actor }) => eventos(req, pieceChannel((await getReview(db, actor, params.versao)).piece.id)));
