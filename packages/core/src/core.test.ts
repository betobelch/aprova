import { describe, expect, it } from 'vitest';
import {
  areaFrom, can, cleanText, dateTime, escapeHtml, fitView, isValidAnchor, mentionedIds, resolveAccess, shortDate,
  sniff, splitMentions, toRelative, toScreen, zoomAt,
} from './index';

describe('posição relativa', () => {
  const page = { width: 1440, height: 4000 };
  it('vai para a tela e volta ao mesmo ponto em qualquer zoom', () => {
    for (const scale of [0.1, 0.37, 1, 3.3, 8]) {
      const view = { scale, tx: -120.5, ty: 44 };
      const back = toRelative(toScreen({ x: 0.314, y: 0.777 }, view, page), view, page);
      expect(back.x).toBeCloseTo(0.314, 5);
      expect(back.y).toBeCloseTo(0.777, 5);
    }
  });
  it('zoom mantém parado o ponto sob o cursor', () => {
    const view = fitView(page, { width: 900, height: 700 });
    const at = { x: 400, y: 300 };
    const before = toRelative(at, view, page);
    const after = toRelative(at, zoomAt(view, 2.5, at, 0.05), page);
    expect(after.x).toBeCloseTo(before.x, 5);
    expect(after.y).toBeCloseTo(before.y, 5);
  });
  it('clique fora da página fica preso na borda', () => {
    expect(toRelative({ x: -50, y: 99999 }, { scale: 1, tx: 0, ty: 0 }, page)).toEqual({ x: 0, y: 1 });
  });
  it('arrastar em qualquer direção gera a mesma área', () => {
    const a = { x: 0.2, y: 0.8 };
    const b = { x: 0.5, y: 0.4 };
    expect(areaFrom(a, b)).toEqual(areaFrom(b, a));
    expect(isValidAnchor(areaFrom(a, b))).toBe(true);
  });
  it('recusa posições inválidas', () => {
    for (const bad of [{ x: 1.2, y: 0 }, { x: NaN, y: 0 }, { x: 0.9, y: 0, w: 0.2, h: 0.1 }, { x: 0, y: 0, w: 0.1 }, { x: 0, y: 0, w: 0, h: 0.1 }])
      expect(isValidAnchor(bad)).toBe(false);
  });
});

describe('texto', () => {
  it('menções: nome completo, maior nome primeiro, sem casar e-mail nem prefixo', () => {
    const team = [{ id: '1', name: 'Ana' }, { id: '2', name: 'Ana Souza' }];
    expect(mentionedIds('Oi @Ana Souza, vê com a @ana?', team)).toEqual(['2', '1']);
    expect(mentionedIds('contato@ana.com e @Anabela', team)).toEqual([]);
    expect(splitMentions('a @Ana b', team).map((s) => s.text).join('')).toBe('a @Ana b');
  });
  it('tira controle e inversão de direção, mantém < e >', () => {
    expect(cleanText('  a\u202eb\u0000 <b>x</b>\r\n ')).toBe('ab <b>x</b>');
    expect(escapeHtml('<img onerror="x">')).toBe('&lt;img onerror=&quot;x&quot;&gt;');
  });
  it('datas no horário de Brasília', () => {
    expect(shortDate('2026-12-18T17:32:00Z')).toBe('18 dez');
    expect(dateTime('2026-12-18T17:32:00Z')).toBe('18/12 às 14h32');
  });
});

describe('tipo real do arquivo', () => {
  it('reconhece pela assinatura e recusa o resto', () => {
    expect(sniff(Buffer.from('%PDF-1.7'))).toBe('pdf');
    expect(sniff(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg');
    expect(sniff(Buffer.from('RIFF0000WEBP'))).toBe('webp');
    expect(sniff(Buffer.from('<svg onload=alert(1)>'))).toBeNull();
    expect(sniff(Buffer.from('MZ'))).toBeNull();
    expect(sniff(new Uint8Array())).toBeNull();
  });
});

describe('cobrança → acesso', () => {
  const now = new Date('2026-12-23T12:00:00Z');
  const day = (n: number) => new Date(now.getTime() + n * 864e5);
  const base = { plan: 'SOLO' as const, trialEndsAt: null, graceUntil: null, currentPeriodEnd: null };
  it('teste vale com limites do Estúdio e depois vira somente leitura', () => {
    expect(resolveAccess({ ...base, status: 'TRIALING', trialEndsAt: day(1) }, now)).toMatchObject({ writable: true, plan: { id: 'STUDIO' } });
    expect(resolveAccess({ ...base, status: 'TRIALING', trialEndsAt: day(-1) }, now)).toMatchObject({ writable: false, reason: 'trial-ended' });
  });
  it('falha de pagamento tem tolerância', () => {
    expect(resolveAccess({ ...base, status: 'PAST_DUE', graceUntil: day(3) }, now).writable).toBe(true);
    expect(resolveAccess({ ...base, status: 'PAST_DUE', graceUntil: day(-1) }, now).reason).toBe('payment');
  });
  it('cancelado usa até o fim do período pago', () => {
    expect(resolveAccess({ ...base, status: 'CANCELED', currentPeriodEnd: day(10) }, now).writable).toBe(true);
    expect(resolveAccess({ ...base, status: 'CANCELED', currentPeriodEnd: day(-1) }, now).writable).toBe(false);
  });
});

it('perfis', () => {
  expect(can('VIEWER', 'work:write')).toBe(false);
  expect(can('DESIGNER', 'work:write')).toBe(true);
  expect(can('DESIGNER', 'studio:manage')).toBe(false);
  expect(can('OWNER', 'billing:manage')).toBe(true);
});
