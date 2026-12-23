import { ForbiddenError } from '@aprova/core';
import { decide } from '@aprova/server';
import { json, route } from '@/lib/api';
import { db } from '@/lib/auth';

export const POST = route<{ versao: string }>(async ({ req, params, actor }) => {
  if (actor.kind !== 'reviewer') throw new ForbiddenError('Só o cliente aprova ou pede ajustes.');
  return decide(db, actor, params.versao, json(await req.text()));
});
