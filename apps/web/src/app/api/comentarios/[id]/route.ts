import { updateComment } from '@aprova/server';
import { json, route } from '@/lib/api';
import { db } from '@/lib/auth';

export const PATCH = route<{ id: string }>(async ({ req, params, actor }) => updateComment(db, actor, params.id, json(await req.text())));
