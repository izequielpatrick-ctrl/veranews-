// gerar.js — Veranews: gera páginas .html individuais + sitemaps.xml a partir do index.html
// NÃO altera o index.html nem o design. Só CRIA/ATUALIZA: /artigos/*.html, /artigos/index.html e /sitemaps.xml
const fs = require('fs');
const path = require('path');
const vm = require('vm');

/* ===== Configuração ===== */
const NOME = 'Veranews';
const PASTA = 'artigos';
// Endereço do site: usa o ficheiro CNAME (domínio próprio) se existir; senão o endereço do GitHub Pages.
function enderecoSite() {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/+$/, '');
  if (fs.existsSync('CNAME')) {
    const d = fs.readFileSync('CNAME', 'utf8').trim();
    if (d) return 'https://' + d;
  }
  const repo = process.env.GITHUB_REPOSITORY; // ex.: izequielpatrick-ctrl/Veranews
  if (repo) {
    const [dono, nome] = repo.split('/');
    return nome.toLowerCase() === (dono + '.github.io').toLowerCase()
      ? `https://${dono}.github.io`
      : `https://${dono}.github.io/${nome}`;
  }
  return 'https://izequielpatrick-ctrl.github.io/Veranews';
}
const SITE = enderecoSite();
const GA = 'G-7ZE1PDK3YM';

/* ===== Ler o EDITOR do index.html ===== */
const html = fs.readFileSync('index.html', 'utf8');
const ini = html.indexOf('const EDITOR=[');
if (ini < 0) { console.error('Não encontrei "const EDITOR=[" no index.html'); process.exit(1); }
const inicioArr = html.indexOf('[', ini);
// encontra o "]" que fecha o array (ignorando textos entre aspas)
let prof = 0, str = null, esc = false, fim = -1;
for (let i = inicioArr; i < html.length; i++) {
  const c = html[i];
  if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === str) str = null; continue; }
  if (c === '"' || c === "'" || c === '`') { str = c; continue; }
  if (c === '[') prof++;
  else if (c === ']') { prof--; if (prof === 0) { fim = i; break; } }
}
if (fim < 0) { console.error('Não consegui ler o fim da lista EDITOR'); process.exit(1); }
const artigos = vm.runInNewContext(html.slice(inicioArr, fim + 1));

/* ===== Utilitários ===== */
const esc_ = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slugDe = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '') || 'artigo';
const dataISO = d => { const x = new Date(d); return isNaN(x) ? new Date().toISOString() : x.toISOString(); };
const dataBonita = d => { const x = new Date(d); if (isNaN(x)) return ''; const M = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']; return `${x.getDate()} ${M[x.getMonth()]} ${x.getFullYear()}`; };
const idioma = a => /[ñ¿¡]|\b(el|los|las|una|sobre)\b/i.test(a.titulo + ' ' + (a.resumo || '')) && !/\b(o|os|as|uma|com)\b/i.test(a.titulo) ? 'es' : 'pt';
const curto = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…'; };

function corpoHtml(ps) {
  let out = '', lista = false;
  const fecha = () => { if (lista) { out += '</ul>\n'; lista = false; } };
  for (const p of ps) {
    if (/^[•\-\*] /.test(p)) { if (!lista) { out += '<ul>\n'; lista = true; } out += `<li>${esc_(p.slice(2))}</li>\n`; continue; }
    fecha();
    if (p.startsWith('### ')) out += `<h3>${esc_(p.slice(4))}</h3>\n`;
    else if (p.startsWith('## ')) out += `<h2>${esc_(p.slice(3))}</h2>\n`;
    else out += `<p>${esc_(p)}</p>\n`;
  }
  fecha();
  return out;
}

const CSS = `:root{--lilas:#6D28D9;--lilas-claro:#F3EEFD;--borda:#E5E7EB;--texto:#111827;--suave:#6B7280}
*{box-sizing:border-box;margin:0;padding:0}
body{background:#fff;color:var(--texto);font:17px/1.7 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
a{color:var(--lilas);text-decoration:none}a:hover{text-decoration:underline}
.wrap{max-width:720px;margin:0 auto;padding:0 16px 48px}
header{padding:18px 0 12px;border-bottom:1px solid var(--borda);margin-bottom:20px}
.logo{display:inline-block;font-size:1.5rem;font-weight:700;letter-spacing:-.02em;color:var(--texto)}
.logo b{background:var(--lilas);color:#fff;padding:0 7px;border-radius:6px;margin-right:4px}
.logo:hover{text-decoration:none}
.tag{display:inline-block;background:var(--lilas-claro);color:var(--lilas);font-size:.75rem;font-weight:600;padding:2px 10px;border-radius:999px;margin-right:6px}
h1{font-size:1.7rem;line-height:1.25;margin:12px 0 8px;letter-spacing:-.01em}
h2{font-size:1.3rem;margin:26px 0 8px}h3{font-size:1.1rem;margin:20px 0 6px}
p{margin:0 0 14px}ul{margin:0 0 14px 22px}li{margin-bottom:6px}
.meta{font-size:.85rem;color:var(--suave);margin-bottom:18px}
.fonte{margin-top:22px;padding-top:14px;border-top:1px solid var(--borda);font-size:.9rem;color:var(--suave)}
.mais{margin-top:30px;padding-top:16px;border-top:1px solid var(--borda)}.mais h2{font-size:1.1rem;margin-top:0}
.voltar{display:inline-block;margin-top:24px;font-weight:600}
footer{margin-top:30px;font-size:.8rem;color:var(--suave)}`;

function cabeca({ titulo, desc, url, lang, extra = '' }) {
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc_(titulo)}</title>
<meta name="description" content="${esc_(desc)}">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="${url}">
<meta property="og:site_name" content="${NOME}">
<meta property="og:title" content="${esc_(titulo)}">
<meta property="og:description" content="${esc_(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:type" content="article">
<meta name="twitter:card" content="summary_large_image">${extra}
<script async src="https://www.googletagmanager.com/gtag/js?id=${GA}"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${GA}');</script>
<style>${CSS}</style>
</head>`;
}

/* ===== Gerar páginas ===== */
fs.mkdirSync(PASTA, { recursive: true });
const usados = new Set();
const itens = artigos.map(a => {
  let s = slugDe(a.titulo), n = 2; const base = s;
  while (usados.has(s)) s = base + '-' + n++;
  usados.add(s);
  return { a, slug: s, url: `${SITE}/${PASTA}/${s}.html` };
});

// Ordena do mais recente para o mais antigo
itens.sort((x, y) => new Date(y.a.data) - new Date(x.a.data));

// Apaga páginas antigas geradas que já não existem no index.html
for (const f of fs.readdirSync(PASTA)) {
  if (f.endsWith('.html') && f !== 'index.html' && !usados.has(f.slice(0, -5))) fs.unlinkSync(path.join(PASTA, f));
}

for (const { a, slug, url } of itens) {
  const lang = idioma(a);
  const desc = curto(a.resumo || (a.conteudo || [])[0], 158);
  const iso = dataISO(a.data);
  const jsonld = {
    '@context': 'https://schema.org', '@type': 'NewsArticle',
    mainEntityOfPage: url, headline: curto(a.titulo, 110), description: desc,
    datePublished: iso, dateModified: iso, inLanguage: lang, articleSection: a.categoria,
    author: { '@type': 'Person', name: (a.fonte || '').split('·')[0].trim() || NOME },
    publisher: { '@type': 'Organization', name: NOME, url: SITE + '/' }
  };
  if (a.imagem) jsonld.image = [a.imagem];
  const outros = itens.filter(o => o.slug !== slug).slice(0, 6)
    .map(o => `<li><a href="${o.slug}.html">${esc_(o.a.titulo)}</a></li>`).join('\n');
  const pagina = `${cabeca({ titulo: `${a.titulo} | ${NOME}`, desc, url, lang, extra: `\n<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>` })}
<body>
<div class="wrap">
<header><a class="logo" href="${SITE}/"><b>Vera</b>news</a></header>
<article>
<span class="tag">${esc_(a.categoria)}</span>${a.pais ? `<span class="tag">${esc_(a.pais)}</span>` : ''}
<h1>${esc_(a.titulo)}</h1>
<div class="meta">${dataBonita(a.data)}${a.fonte ? ' • ' + esc_(a.fonte) : ''}</div>
${corpoHtml(a.conteudo || [])}${a.link ? `<div class="fonte">Fonte original: <a href="${esc_(a.link)}" target="_blank" rel="noopener nofollow">${esc_(a.ltxt || a.fonte || a.link)}</a></div>` : ''}
</article>
<div class="mais"><h2>Mais no ${NOME}</h2><ul>
${outros}
</ul></div>
<a class="voltar" href="${SITE}/">← Voltar ao ${NOME}</a>
<footer>© ${NOME} • Notícias claras e artigos científicos, com as fontes à vista.</footer>
</div>
</body>
</html>
`;
  fs.writeFileSync(path.join(PASTA, slug + '.html'), pagina);
}

/* ===== Página-índice de todos os artigos (ajuda o Google a descobrir tudo) ===== */
const urlIdx = `${SITE}/${PASTA}/`;
fs.writeFileSync(path.join(PASTA, 'index.html'), `${cabeca({ titulo: `Todos os artigos e notícias | ${NOME}`, desc: 'Lista completa de notícias e artigos científicos publicados no Veranews.', url: urlIdx, lang: 'pt' })}
<body>
<div class="wrap">
<header><a class="logo" href="${SITE}/"><b>Vera</b>news</a></header>
<h1>Todos os artigos e notícias</h1>
<ul>
${itens.map(o => `<li><a href="${o.slug}.html">${esc_(o.a.titulo)}</a> <span class="meta">— ${dataBonita(o.a.data)}</span></li>`).join('\n')}
</ul>
<a class="voltar" href="${SITE}/">← Voltar ao ${NOME}</a>
</div>
</body>
</html>
`);

/* ===== sitemaps.xml ===== */
const hoje = new Date().toISOString();
const urls = [
  `<url><loc>${SITE}/</loc><lastmod>${hoje}</lastmod><changefreq>hourly</changefreq><priority>1.0</priority></url>`,
  `<url><loc>${urlIdx}</loc><lastmod>${hoje}</lastmod><changefreq>daily</changefreq><priority>0.6</priority></url>`,
  ...itens.map(o => `<url><loc>${o.url}</loc><lastmod>${dataISO(o.a.data)}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>`)
];
const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
fs.writeFileSync('sitemaps.xml', xml);
fs.writeFileSync('sitemap.xml', xml); // cópia com o nome padrão, por segurança

console.log(`OK: ${itens.length} páginas geradas em /${PASTA}/ e sitemaps.xml atualizado (${SITE})`);
