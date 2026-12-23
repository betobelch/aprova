import { getReview } from '@aprova/server';
import { route } from '@/lib/api';
import { db } from '@/lib/auth';

export const GET = route<{ versao: string }>(({ params, actor }) => getReview(db, actor, params.versao));
