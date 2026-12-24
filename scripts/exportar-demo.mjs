// Gera uma versão só de arquivos da tela de revisão, para portfólios sem servidor.
// Uso: npm run exportar:demo [-- /caminho/base]   (padrão: /demos/aprova; saída em .data/demo-estatica)
// Leva só o que funciona no navegador: revisão, comparação e referência. Contas, API e banco ficam de fora.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const raiz = path.resolve(import.meta.dirname, '..');
const base = process.argv[2] ?? '/demos/aprova';
const web = path.join(raiz, 'apps/web');
const app = path.join(raiz, 'apps/.estatica');
rmSync(app, { recursive: true, force: true });
mkdirSync(path.join(app, 'src/app'), { recursive: true });
for (const p of ['public', 'package.json', 'tsconfig.json', 'src/components', 'src/styles', 'src/lib/demo.ts', 'src/lib/form.ts', 'src/app/demonstracao', 'src/app/referencia']) cpSync(path.join(web, p), path.join(app, p), { recursive: true });
// Componentes que dependem de ações do servidor.
for (const p of ['enviar-cliente', 'entrada-cliente', 'enviar-arquivo']) rmSync(path.join(app, `src/components/${p}.tsx`), { force: true });

let layout = readFileSync(path.join(web, 'src/app/layout.tsx'), 'utf8');
const trocar = (de, para) => { if (!layout.includes(de)) throw new Error(`Layout mudou: ${de}`); layout = layout.replace(de, () => para); };
trocar("export const dynamic = 'force-dynamic';", "export const dynamic = 'force-static';");
trocar("import '@/styles/base.css';", "import '@/styles/base.css';\nimport './faixa.css';");
trocar('export const metadata: Metadata = {', 'export const metadata: Metadata = {\n  robots: { index: false, follow: false },');
trocar('<body>{children}</body>', '<body><div className="faixa-demo" role="note"><a href="/#cases">← Bit &amp; Traço</a><span>Demonstração · dados fictícios</span></div>{children}</body>');
writeFileSync(path.join(app, 'src/app/layout.tsx'), layout);
writeFileSync(path.join(app, 'src/app/faixa.css'), `:root { --faixa: 40px; }
.faixa-demo { display: flex; align-items: center; justify-content: space-between; gap: 16px; height: var(--faixa); padding: 0 16px; background: var(--tinta); color: var(--sobre-tinta); font-size: var(--t-2); }
.faixa-demo a { font-weight: 600; }
.faixa-demo :focus-visible { outline-color: var(--sobre-tinta); }
`);
cpSync(path.join(app, 'src/app/demonstracao/page.tsx'), path.join(app, 'src/app/page.tsx'));
writeFileSync(path.join(app, 'next.config.ts'), `import path from 'node:path';
export default { output: 'export', basePath: ${JSON.stringify(base)}, trailingSlash: true, poweredByHeader: false, transpilePackages: ['@aprova/core'], outputFileTracingRoot: path.resolve(import.meta.dirname, '../..') };
`);
const r = spawnSync('npx', ['next', 'build'], { cwd: app, stdio: 'inherit', shell: true, env: { ...process.env, NEXT_PUBLIC_BASE: base, NEXT_TELEMETRY_DISABLED: '1' } });
if (r.status) process.exit(r.status);
const saida = path.join(raiz, '.data/demo-estatica');
rmSync(saida, { recursive: true, force: true });
cpSync(path.join(app, 'out'), saida, { recursive: true });
rmSync(app, { recursive: true, force: true });
console.log(`Pronto em ${saida}`);
