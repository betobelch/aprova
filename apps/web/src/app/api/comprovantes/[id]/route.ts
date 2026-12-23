import { receiptUrl } from '@aprova/server';
import { route } from '@/lib/api';
import { db } from '@/lib/auth';

export const GET = route<{ id: string }>(async ({ params, actor }) => Response.redirect(await receiptUrl(db, actor, params.id), 302));
