import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { UserError } from './errors';

const blocked = new net.BlockList();
for (const [a, p] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]] as const)
  blocked.addSubnet(a, p, 'ipv4');

/** Só endereços públicos. Em IPv6, aceita apenas 2000::/3, menos as faixas que embutem IPv4 ou são de documentação. */
export function isPublicAddress(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) return !blocked.check(ip, 'ipv4');
  if (family !== 6) return false;
  const first = parseInt(ip.split(':')[0] || '0', 16);
  if (first < 0x2000 || first > 0x3fff) return false;
  return !(first === 0x2002 || /^2001:(0{0,4}|db8|0db8):/i.test(ip));
}

export function assertWebhookUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UserError('Confira os campos destacados.', { url: 'Informe um endereço completo, com https://.' });
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (url.protocol !== 'https:' || url.username || url.password || (net.isIP(host) && !isPublicAddress(host)) || /(^|\.)(localhost|local|internal)$/i.test(host))
    throw new UserError('Confira os campos destacados.', { url: 'Use um endereço https:// público.' });
  return url;
}

/**
 * A verificação acontece na resolução de nome usada pela própria conexão, então o DNS
 * não consegue responder um IP público na checagem e outro interno na hora de conectar.
 */
const guardedLookup: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, '', 4);
    const safe = addresses.filter((a) => isPublicAddress(a.address));
    if (safe.length === 0) return callback(new Error('Destino não permitido.'), '', 4);
    if (options.all) return callback(null, safe);
    callback(null, safe[0]!.address, safe[0]!.family);
  });
};

/** POST sem seguir redirecionamentos, com 10 s de limite. Devolve o status HTTP. */
export function guardedPost(raw: string, body: string, headers: Record<string, string>): Promise<number> {
  const url = assertWebhookUrl(raw);
  return new Promise((ok, fail) => {
    const req = https.request(url, { method: 'POST', lookup: guardedLookup, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), 'User-Agent': 'Aprova-Webhook/1', ...headers }, signal: AbortSignal.timeout(10_000) }, (res: http.IncomingMessage) => {
      res.destroy();
      ok(res.statusCode ?? 0);
    });
    req.on('error', fail);
    req.end(body);
  });
}
