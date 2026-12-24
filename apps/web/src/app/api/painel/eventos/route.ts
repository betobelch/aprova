import { ForbiddenError } from '@aprova/core';
import { studioChannel } from '@aprova/server';
import { route } from '@/lib/api';
import { eventos } from '@/lib/eventos';

export const dynamic = 'force-dynamic';
export const GET = route<object>(async ({ req, actor }) => {
  if (actor.kind !== 'member') throw new ForbiddenError();
  return eventos(req, studioChannel(actor.studioId));
});
