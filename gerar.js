// gerar.js — Veranews (versão 3: com memória + recolha de 8 em 8 horas)
// 0) Recolhe 3 notícias (Global Voices e Agência Brasil Internacional, 300+ palavras) e 2 artigos (The Conversation, 800+ palavras)
// 1-7) Gera páginas em /artigos/ + sitemaps.xml + robots.txt (só se faltar).
// NÃO altera o index.html. As páginas antigas NUNCA são apagadas.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const NOME = 'Veranews';
const PASTA = 'artigos';
const GA = 'G-7ZE1PDK3YM';

/* ===== Endereço do site (usa o CNAME se existir) ===== */
function enderecoSite() {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/+$/, '');
  if (fs.existsSync('CNAME')) {
    const d = fs.readFileSync('CNAME', 'utf8').trim().split(/\s+/)[0];
    if (d) return 'https://' + d;
  }
  const repo = process.env.GITHUB_REPOSITORY;
  if (repo) {
    const [dono, nome] = repo.split('/');
    return nome.toLowerCase() === (dono + '.github.io').toLowerCase()
      ? `https://${dono}.github.io` : `https://${dono}.github.io/${nome}`;
  }
  return 'https://izequielpatrick-ctrl.github.io/veranews-';
}
const SITE = enderecoSite();

/* ===== Utilitários ===== */
const esc_ = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const slugDe = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '') || 'artigo';
const hash6 = s => crypto.createHash('md5').update(s).digest('hex').slice(0, 6);
const dataISO = d => { const x = new Date(d); return isNaN(x) ? new Date().toISOString() : x.toISOString(); };
const dataBonita = d => { const x = new Date(d); if (isNaN(x)) return ''; const M = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']; return `${x.getDate()} ${M[x.getMonth()]} ${x.getFullYear()}`; };
const curto = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…'; };

/* ===== 0) Recolha: só fontes com licença de republicação ===== */
const NOTICIAS = 3, ARTIGOS = 2;
const FONTES_NOTICIAS = [
  'https://pt.globalvoices.org/feed/',
  'https://agenciabrasil.ebc.com.br/rss/internacional/feed.xml'
];
// País em prioridade: muda a cada 8 horas (hora de Moçambique)
const PAISES = [
  ['Estados Unidos', /Estados Unidos|\bEUA\b|Washington|norte-american|estadunidense/],
  ['Coreia do Sul', /Coreia do Sul|sul-corean|\bSeul\b/],
  ['Suécia', /Suécia|\bsuec[oa]s?\b|Estocolmo/i],
  ['Portugal', /Portugal|portugues[ae]s? |Lisboa/],
  ['Reino Unido', /Reino Unido|britânic|Londres|Inglaterra/],
  ['Canadá', /Canadá|canadian|canadense|Ottawa|Toronto/]
];
const TURNO = Math.floor((Date.now() + 2 * 36e5) / (8 * 36e5)) % PAISES.length;
// quanto menor, mais prioridade: país do turno, depois os outros da lista, depois o resto do mundo
function prioridade(a) {
  const t = a.titulo + ' ' + a.conteudo.slice(0, 3).join(' ');
  if (PAISES[TURNO][1].test(t)) return 0;
  return PAISES.some(p => p[1].test(t)) ? 1 : 2;
}
const FONTES_ARTIGOS = ['https://theconversation.com/br/articles.atom'];

// Artigos: o tema em prioridade também muda a cada 8 horas
const TEMAS = [
  ['Saúde', /saúde|doença|cancro|câncer|vacina|medicin|cérebro/i],
  ['Clima e ambiente', /clima|aquecimento|ambient|oceano|energia|biodiversidade/i],
  ['Tecnologia', /tecnolog|inteligência artificial|digital|internet|robô/i],
  ['Espaço e física', /espaço|espacial|astron|planeta|universo|física|quântic/i],
  ['Economia mundial', /econom|comércio|mercado|inflação|trabalho/i],
  ['Educação e sociedade', /educação|escola|ensino|criança|sociedade|cultura/i]
];
const TEMA = Math.floor((Date.now() + 2 * 36e5) / (8 * 36e5)) % TEMAS.length;
// 0 = tema do turno; 1 = outros temas; 2 = assuntos centrados no Brasil
function prioridadeArtigo(a) {
  const t = a.titulo + ' ' + (a.conteudo[0] || '');
  if (/Brasil|brasileir/i.test(t)) return 2;
  return TEMAS[TEMA][1].test(t) ? 0 : 1;
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»',
  aacute: 'á', agrave: 'à', acirc: 'â', atilde: 'ã', eacute: 'é', ecirc: 'ê', iacute: 'í', oacute: 'ó', ocirc: 'ô', otilde: 'õ', uacute: 'ú', ccedil: 'ç',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ccedil: 'Ç' };
const descod = s => String(s).replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
  if (e[0] !== '#') return ENT[e] ?? m;
  const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
  return n <= 0x10ffff ? String.fromCodePoint(n) : m;
});
const campo = (x, tag) => {
  const m = x.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`));
  if (!m) return '';
  const c = m[1].match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/);
  return c ? c[1] : descod(m[1]);
};
const soTexto = h => descod(h.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').replace(/ ([.,;:!?])/g, '$1').trim();
function paragrafos(html) {
  const limpo = html.replace(/<(script|style|figure|iframe|aside)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<h[1-6][^>]*>/gi, '\n## ').replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<\/(p|h[1-6]|li|div|blockquote)>|<br\s*\/?>/gi, '\n');
  return limpo.split(/\n+/).map(soTexto).filter(p => p && p !== '##' && p !== '-');
}
const palavras = ps => ps.join(' ').split(/\s+/).filter(Boolean).length;

async function lerFeed(url) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'Veranews/3.0' }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const xml = await r.text();
    const itens = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/g) || [];
    console.log(`Fonte ${url}: ${itens.length} itens.`);
    return itens;
  } catch (e) { console.log('Aviso: falhou', url, e.message); return []; }
}

function ler(x, tipo) {
  const titulo = soTexto(campo(x, 'title'));
  const link = (x.match(/<link[^>]*rel="alternate"[^>]*href="([^"]+)"/) || x.match(/<link[^>]*href="([^"]+)"/) || [])[1] || campo(x, 'link').trim();
  const html = [campo(x, 'content:encoded'), campo(x, 'content'), campo(x, 'description')].sort((a, b) => b.length - a.length)[0];
  const conteudo = paragrafos(html);
  const data = dataISO(campo(x, 'published') || campo(x, 'pubDate') || campo(x, 'updated'));
  const autores = [...x.matchAll(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>/g)].map(m => soTexto(m[1])).join('; ');
  if (tipo === 'noticia' && /globalvoices\.org/.test(link)) {
    const autor = soTexto(campo(x, 'dc:creator')) || 'Global Voices';
    const t = titulo + ' ' + conteudo.slice(0, 3).join(' ');
    return { titulo, link, data, conteudo, resumo: curto(conteudo[0], 200), categoria: 'Mundo', pais: (PAISES.find(p => p[1].test(t)) || ['Mundo'])[0],
      fonte: `${autor} · Global Voices`, imagem: '', ltxt: 'Artigo original no Global Voices (CC BY 3.0)' };
  }
  if (tipo === 'noticia') {
    // material de agências parceiras não pode ser republicado
    if (/reuters|agência lusa|proibida a reprodução|\bRTP\b|\bAFP\b/i.test(html)) return null;
    const img = (html.match(/<img[^>]+src="(https:\/\/imagens\.ebc\.com\.br\/[^"]+)"/) || [])[1] || '';
    return { titulo, link, data, conteudo, resumo: curto(conteudo[0], 200), categoria: 'Mundo', pais: (PAISES.find(p => p[1].test(titulo + ' ' + conteudo.slice(0, 3).join(' '))) || ['Mundo'])[0],
      fonte: 'Agência Brasil', imagem: /Agência Brasil/.test(html) ? descod(img) : '',
      ltxt: 'Agência Brasil (CC BY)' };
  }
  // artigos: texto sem edição, com autores, ligação e contador (exigidos pela licença CC BY-ND)
  const id = (link.match(/(\d+)\/?$/) || [])[1];
  const contador = descod((html.match(/https:\/\/counter\.theconversation\.com\/[^"'\s<>]+/) || [])[0] || '')
    || (id ? `https://counter.theconversation.com/content/${id}/count.gif?distributor=republish-lightbox-basic` : '');
  if (!autores || !contador) return null;
  return { titulo, link, data, conteudo, resumo: curto(conteudo[0], 200), categoria: 'Artigos Científicos', pais: 'Mundo',
    fonte: `${autores} · The Conversation`, imagem: '', contador, ltxt: 'Artigo original no The Conversation (CC BY-ND)' };
}

async function recolher(ficheiro, fontes, tipo, quantos, minimo, dias) {
  let antes = [];
  try { antes = JSON.parse(fs.readFileSync(ficheiro, 'utf8')); } catch (e) {}
  const itens = (await Promise.all(fontes.map(lerFeed))).flat();
  const novos = itens.map(x => ler(x, tipo))
    .filter(a => a && a.titulo && a.link && Date.now() - new Date(a.data) < dias * 864e5 && palavras(a.conteudo) >= minimo)
    .filter(a => !antes.some(b => b.link === a.link) && !jaPublicado(a.link))
    .sort((a, b) => (tipo === 'noticia' ? prioridade(a) - prioridade(b) : prioridadeArtigo(a) - prioridadeArtigo(b)) || new Date(b.data) - new Date(a.data))
    .filter((a, i, l) => l.findIndex(b => b.link === a.link) === i)
    .slice(0, quantos);
  console.log(`${ficheiro}: ${novos.length} publicações novas (mínimo ${minimo} palavras).`);
  if (novos.length) fs.writeFileSync(ficheiro, JSON.stringify([...novos, ...antes].slice(0, quantos), null, 1));
}
function jaPublicado(link) {
  if (!fs.existsSync(PASTA)) return false;
  return fs.readdirSync(PASTA).some(f => f.endsWith('.html') && fs.readFileSync(path.join(PASTA, f), 'utf8').includes(`"isBasedOn":"${link}"`));
}

// Deteta o idioma do texto (pt, es ou en) para o Google classificar bem a página
function idioma(a) {
  const t = ' ' + (a.titulo + ' ' + (a.resumo || '') + ' ' + ((a.conteudo || [])[0] || '')).toLowerCase().replace(/[^a-zà-ÿñ¿¡ ]/g, ' ') + ' ';
  const conta = L => L.reduce((n, w) => n + (t.split(' ' + w + ' ').length - 1), 0);
  const pt = conta(['o','os','as','uma','com','não','para','dos','das','que','em','do','da']);
  const es = conta(['el','los','las','una','con','para','del','que','en','por','más','pero']) + (/[ñ¿¡]/.test(t) ? 3 : 0);
  const en = conta(['the','and','of','to','in','is','for','on','with','that','as','by','from']);
  return en > pt && en > es ? 'en' : es > pt ? 'es' : 'pt';
}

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
<link rel="canonical" href="${esc_(url)}">
<meta property="og:site_name" content="${NOME}">
<meta property="og:title" content="${esc_(titulo)}">
<meta property="og:description" content="${esc_(desc)}">
<meta property="og:url" content="${esc_(url)}">
<meta property="og:type" content="article">
<meta name="twitter:card" content="summary">${extra}
<script async src="https://www.googletagmanager.com/gtag/js?id=${GA}"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${GA}');</script>
<style>${CSS}</style>
</head>`;
}

async function main() {
console.log('País em prioridade neste turno:', PAISES[TURNO][0], '| Tema dos artigos:', TEMAS[TEMA][0]);
await recolher('noticias.json', FONTES_NOTICIAS, 'noticia', NOTICIAS, 300, 14);
await recolher('artigos.json', FONTES_ARTIGOS, 'artigo', ARTIGOS, 801, 30);

/* ===== 1) Memória: ler as páginas que já existem em /artigos/ ===== */
fs.mkdirSync(PASTA, { recursive: true });
const mapa = new Map(); // slug -> { slug, titulo, data, categoria, copia }
for (const f of fs.readdirSync(PASTA)) {
  if (!f.endsWith('.html') || f === 'index.html') continue;
  try {
    const h = fs.readFileSync(path.join(PASTA, f), 'utf8');
    const ld = h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    const j = ld ? JSON.parse(ld[1]) : {};
    const h1 = h.match(/<h1>([\s\S]*?)<\/h1>/);
    const titulo = h1 ? unesc(h1[1]) : (j.headline || f.slice(0, -5));
    mapa.set(f.slice(0, -5), { slug: f.slice(0, -5), titulo, data: j.datePublished || new Date().toISOString(), categoria: j.articleSection || '', copia: !!j.isBasedOn });
  } catch (e) { console.log('Aviso: não consegui ler', f); }
}
console.log(`Memória: ${mapa.size} páginas já existentes mantidas.`);

/* ===== 2) Ler as publicações atuais (index.html + noticias.json + artigos.json) ===== */
let artigos = [];
if (!fs.existsSync('index.html')) {
  console.log('Aviso: index.html não existe agora (foi apagado?). Mantenho o histórico e refaço só o sitemap.');
} else {
  const html = fs.readFileSync('index.html', 'utf8');
  const ini = html.indexOf('const EDITOR=[');
  if (ini < 0) {
    console.log('Aviso: não encontrei "const EDITOR=[" no index.html.');
  } else {
    const a0 = html.indexOf('[', ini);
    let prof = 0, str = null, esc = false, fim = -1;
    for (let i = a0; i < html.length; i++) {
      const c = html[i];
      if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === str) str = null; continue; }
      if (c === '"' || c === "'" || c === '`') { str = c; continue; }
      if (c === '[') prof++; else if (c === ']') { prof--; if (prof === 0) { fim = i; break; } }
    }
    try { artigos = vm.runInNewContext(html.slice(a0, fim + 1)); }
    catch (e) { console.log('Aviso: não consegui ler a lista EDITOR:', e.message); artigos = []; }
  }
}
for (const f of ['noticias.json', 'artigos.json']) {
  try { artigos = artigos.concat(JSON.parse(fs.readFileSync(f, 'utf8')).map(a => ({ ...a, copia: true }))); } catch (e) {}
}

/* ===== 3) Escolher o endereço de cada publicação (estável e sem colisões) ===== */
const atuais = [];
const tomados = new Map();
for (const a of artigos) {
  if (!a || !a.titulo) continue;
  let s = slugDe(a.titulo);
  const dono = tomados.get(s) ?? (mapa.has(s) ? mapa.get(s).titulo : null);
  if (dono !== null && dono !== a.titulo) s = s.slice(0, 72).replace(/-+$/, '') + '-' + hash6(a.titulo);
  tomados.set(s, a.titulo);
  atuais.push({ a, slug: s });
  mapa.set(s, { slug: s, titulo: a.titulo, data: dataISO(a.data), categoria: a.categoria || '', copia: !!a.copia });
}

const todos = [...mapa.values()].sort((x, y) => new Date(y.data) - new Date(x.data));
const urlDe = s => `${SITE}/${PASTA}/${s}.html`;

/* ===== 4) Escrever as páginas das publicações atuais ===== */
for (const { a, slug } of atuais) {
  // textos republicados apontam para o original (canonical)
  const url = a.copia ? a.link : urlDe(slug), lang = idioma(a);
  const desc = curto(a.resumo || (a.conteudo || [])[0], 158), iso = dataISO(a.data);
  const jsonld = {
    '@context': 'https://schema.org', '@type': 'NewsArticle', mainEntityOfPage: url,
    headline: curto(a.titulo, 110), description: desc, datePublished: iso, dateModified: iso,
    inLanguage: lang, articleSection: a.categoria,
    author: { '@type': 'Person', name: (a.fonte || '').split('·')[0].trim() || NOME },
    publisher: { '@type': 'Organization', name: NOME, url: SITE + '/' }
  };
  if (a.copia) jsonld.isBasedOn = a.link;
  if (a.imagem && /^https?:\/\//.test(a.imagem)) jsonld.image = [a.imagem];
  const outros = todos.filter(o => o.slug !== slug).slice(0, 8).map(o => `<li><a href="${o.slug}.html">${esc_(o.titulo)}</a></li>`).join('\n');
  fs.writeFileSync(path.join(PASTA, slug + '.html'), `${cabeca({ titulo: `${a.titulo} | ${NOME}`, desc, url, lang, extra: `\n<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>` })}
<body>
<div class="wrap">
<header><a class="logo" href="${SITE}/"><b>Vera</b>news</a></header>
<article>
<span class="tag">${esc_(a.categoria)}</span>${a.pais ? `<span class="tag">${esc_(a.pais)}</span>` : ''}
<h1>${esc_(a.titulo)}</h1>
<div class="meta">${dataBonita(a.data)}${a.fonte ? ' • ' + esc_(a.fonte) : ''}</div>
${corpoHtml(a.conteudo || [])}${a.link ? `<div class="fonte">Fonte original: <a href="${esc_(a.link)}" target="_blank" rel="noopener">${esc_(a.ltxt || a.fonte || a.link)}</a></div>` : ''}${a.contador ? `<img src="${esc_(a.contador)}" alt="" width="1" height="1">` : ''}
</article>
<div class="mais"><h2>Mais no ${NOME}</h2><ul>
${outros}
</ul></div>
<a class="voltar" href="${SITE}/">← Voltar ao ${NOME}</a>
<footer>© ${NOME} • Notícias claras e artigos científicos, com as fontes à vista.</footer>
</div>
</body>
</html>
`);
}

/* ===== 5) Página-índice com TODOS os artigos (histórico completo) ===== */
const urlIdx = `${SITE}/${PASTA}/`;
fs.writeFileSync(path.join(PASTA, 'index.html'), `${cabeca({ titulo: `Todos os artigos e notícias | ${NOME}`, desc: 'Lista completa de notícias e artigos científicos publicados no Veranews.', url: urlIdx, lang: 'pt' })}
<body>
<div class="wrap">
<header><a class="logo" href="${SITE}/"><b>Vera</b>news</a></header>
<h1>Todos os artigos e notícias</h1>
<ul>
${todos.map(o => `<li><a href="${o.slug}.html">${esc_(o.titulo)}</a> <span class="meta">— ${dataBonita(o.data)}</span></li>`).join('\n')}
</ul>
<a class="voltar" href="${SITE}/">← Voltar ao ${NOME}</a>
</div>
</body>
</html>
`);

/* ===== 6) sitemaps.xml com as páginas próprias (antigas + novas) ===== */
const agora = new Date().toISOString();
const urls = [
  `<url><loc>${SITE}/</loc><lastmod>${agora}</lastmod><changefreq>hourly</changefreq><priority>1.0</priority></url>`,
  `<url><loc>${urlIdx}</loc><lastmod>${agora}</lastmod><changefreq>daily</changefreq><priority>0.6</priority></url>`,
  ...todos.filter(o => !o.copia).map(o => `<url><loc>${urlDe(o.slug)}</loc><lastmod>${dataISO(o.data)}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>`)
];
const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
fs.writeFileSync('sitemaps.xml', xml);
fs.writeFileSync('sitemap.xml', xml);

/* ===== 7) robots.txt (só cria se ainda não existir) ===== */
if (!fs.existsSync('robots.txt')) fs.writeFileSync('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemaps.xml\n`);

console.log(`OK: ${atuais.length} publicações atuais | ${todos.length} páginas no total.`);
}
main().catch(e => { console.error(e); process.exit(1); });
