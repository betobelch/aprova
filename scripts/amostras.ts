// Desenha os layouts fictícios usados na demonstração, na landing e nos dados de exemplo.
// Uso: npx tsx scripts/amostras.ts (gera apps/web/public/amostras)
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const out = path.resolve(import.meta.dirname, '../apps/web/public/amostras');
fs.mkdirSync(out, { recursive: true });
const S = 'font-family="Georgia"';
const F = 'font-family="Segoe UI, Helvetica, Arial"';

/** Pão desenhado com formas simples, para não depender de fotos. */
const pao = (x: number, y: number, k: number, casca = '#B4713A') => `<g transform="translate(${x} ${y}) scale(${k})"><ellipse cx="0" cy="84" rx="190" ry="16" fill="#000" opacity=".14"/><path d="M-180 40C-190-50-100-96 0-96S190-50 180 40C176 84 90 88 0 88S-176 84-180 40Z" fill="${casca}"/><path d="M-150 14C-146-46-80-74 0-74S130-52 146-6C100-40 40-44-20-34S-116-8-150 14Z" fill="#fff" opacity=".16"/>${[-100, -34, 32, 98].map((c) => `<path d="M${c - 16} 34C${c - 10}-10 ${c + 8}-44 ${c + 34}-58C${c + 30}-20 ${c + 14} 14 ${c - 16} 34Z" fill="#F0D3A0"/>`).join('')}</g>`;

function home(v: 1 | 2 | 3) {
  const dois = v >= 2;
  const botao = dois ? '#7A2E1D' : '#C9A27A';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="2280"><rect width="1440" height="2280" fill="#F6EFE4"/>
  <text x="80" y="72" ${S} font-size="30" fill="#3B2417">Padaria Aurora</text>
  ${['Pães', 'Encomendas', 'Onde estamos'].map((t, i) => `<text x="${1000 + i * 130}" y="70" ${F} font-size="18" fill="#3B2417">${t}</text>`).join('')}
  <rect x="720" y="112" width="720" height="720" fill="#E3B98A"/>${pao(1080, 480, 1.55)}
  <text ${S} font-size="${dois ? 96 : 72}" fill="#3B2417"><tspan x="80" y="${dois ? 330 : 320}">Pão quente</tspan><tspan x="80" dy="${dois ? 104 : 82}">às seis</tspan><tspan x="80" dy="${dois ? 104 : 82}">da manhã</tspan></text>
  <text ${F} font-size="22" fill="${dois ? '#5B4333' : '#B79C84'}"><tspan x="80" y="620">Fermentação natural, farinha moída na semana</tspan><tspan x="80" dy="34">e forno a lenha desde cedo.</tspan></text>
  <rect x="80" y="700" width="${dois ? 270 : 200}" height="${dois ? 64 : 48}" fill="${botao}"/><text x="${dois ? 215 : 180}" y="${dois ? 740 : 731}" text-anchor="middle" ${F} font-size="${dois ? 21 : 17}" font-weight="600" fill="#fff">${v === 3 ? 'Encomendar pão' : 'Fazer encomenda'}</text>
  <text x="80" y="968" ${S} font-size="52" fill="#3B2417">Do forno de hoje</text>
  ${[['Pão de campanha', '#D9A56B', '#A8622F'], ['Integral com nozes', '#C7B28C', v === 3 ? '#5E3519' : '#7C4A26'], ['Focaccia de alecrim', '#B7BE97', '#C98A43']].map(([t, bg, c], i) => `<rect x="${80 + i * 437}" y="1020" width="406" height="420" fill="${bg}"/>${pao(283 + i * 437, 1240, 0.86, c)}<text x="${80 + i * 437}" y="1490" ${S} font-size="28" fill="#3B2417">${t}</text><text x="${80 + i * 437}" y="1524" ${F} font-size="18" fill="#5B4333">${dois ? ['Casca grossa, miolo úmido', 'Fatia bem, dura quatro dias', 'Azeite, sal e alecrim fresco'][i] : 'Lorem ipsum dolor sit amet'}</text>`).join('')}
  <rect y="1620" width="1440" height="420" fill="#7A2E1D"/><text x="80" y="1770" ${S} font-size="52" fill="#F6EFE4">Encomende até as 18h</text><text x="80" y="1814" ${S} font-size="52" fill="#F6EFE4" dy="16">e retire de manhã</text>
  <rect x="1000" y="1770" width="360" height="72" fill="#F6EFE4"/><text x="1180" y="1814" text-anchor="middle" ${F} font-size="22" font-weight="600" fill="#7A2E1D">Ver o cardápio</text>
  <text x="80" y="2150" ${F} font-size="18" fill="#5B4333">Rua do Exemplo, 100. Aberta de terça a domingo, das 6h às 19h.${v === 3 ? ' Telefone (00) 0000-0000.' : ''}</text></svg>`;
}
function post(v: 1 | 2 | 3) {
  const [fundo, texto] = v === 3 ? ['#7A2E1D', '#F6EFE4'] : ['#EAD9BF', '#3B2417'];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350"><rect width="1080" height="1350" fill="${fundo}"/><circle cx="540" cy="780" r="400" fill="${v === 3 ? '#E3B98A' : '#D9A56B'}"/>${pao(540, 780, 1.7)}<text x="540" y="210" text-anchor="middle" ${S} font-size="118" fill="${texto}">Focaccia nova</text>${v === 1 ? '' : `<text x="540" y="282" text-anchor="middle" ${F} font-size="${v === 3 ? 36 : 24}" fill="${texto}">Aos sábados, a partir das 9h</text>`}<text x="540" y="1280" text-anchor="middle" ${S} font-size="44" fill="${texto}">Padaria Aurora</text></svg>`;
}
/** Marca fictícia de uma livraria: um livro aberto cujas páginas viram onda. */
function logo(v: 1 | 2 | 3) {
  const cor = v === 3 ? '#123B4A' : v === 2 ? '#2B7A8C' : '#3A3A38';
  const paginas = v === 1
    ? '<path d="M0 0C-50-34-120-40-190-26V96C-120 82-50 88 0 122C50 88 120 82 190 96V-26C120-40 50-34 0 0Z"/><path d="M0 0V122"/>'
    : [0, 38, 76].map((y) => `<path d="M-190 ${y}C-150 ${y - 46}-100 ${y - 46}-60 ${y}S40 ${y + 46} 80 ${y}S150 ${y - 40} 190 ${y - 14}"/>`).join('') + '<path d="M-190 0V112C-120 92-50 98 0 130C50 98 120 92 190 112V-14"/>';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="1200" height="900" fill="#FBFAF6"/><g transform="translate(600 350) scale(1.15)" fill="none" stroke="${cor}" stroke-width="${v === 3 ? 15 : 9}" stroke-linejoin="round" stroke-linecap="round">${paginas}</g><text x="600" y="690" text-anchor="middle" ${S} font-size="104" font-weight="${v === 3 ? 700 : 400}" fill="${cor}">Livraria Maré</text><text x="600" y="768" text-anchor="middle" ${F} font-size="30" fill="${cor}">Livros e café</text></svg>`;
}

for (const [name, svg] of ([1, 2, 3] as const).flatMap((v) => [[`home-v${v}`, home(v)], [`post-v${v}`, post(v)], [`logo-v${v}`, logo(v)]] as const)) {
  await sharp(Buffer.from(svg)).webp({ quality: 88 }).toFile(path.join(out, `${name}.webp`));
  await sharp(Buffer.from(svg)).resize({ width: 320 }).webp({ quality: 80 }).toFile(path.join(out, `${name}-mini.webp`));
}
