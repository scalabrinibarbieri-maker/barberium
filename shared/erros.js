// Barberium · registro de erros das páginas (etapa 8, parte 1).
//
// Site do cliente, Área da Equipe e painel do dono ligam o registro ao abrir (ligarRegistro).
// A partir daí, cada erro inesperado vira um registro curto no banco (barberium_report_error):
//   - erro de JavaScript da própria página (uma tela que quebra);
//   - chamada ao banco que falha por defeito (erro 500, função que não existe, permissão
//     negada...), por falta de internet ("rede") ou por demorar demais ("prazo").
// Os avisos que o banco manda de propósito (horário ocupado, sem permissão de ADM, campo
// inválido: código P0001) e o login vencido não são registrados: não são defeitos.
//
// Cada erro ganha um código de 6 letras (E-XXXXXX), o mesmo na tela e no registro, para a
// barbearia ou o cliente poderem dizer qual foi. A mensagem sai sem e-mails, números, ids e
// códigos, e a página vai só com o caminho. No máximo 20 registros por página aberta.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js?v=1';

const LIMITE_POR_PAGINA = 20;
// O fetch de quando a página abriu: o registro não passa pelos interceptadores de outros módulos.
const fetchOriginal = window.fetch.bind(window);
let area = null;
let enviados = 0;
const jaEnviados = new Set();
// Página fechando ou trocando: as chamadas em andamento são cortadas pelo navegador e falham
// como "sem internet". Isso não é defeito (etapa 8, parte 2: o site de teste registrava).
let saindo = false;

// Mesma limpeza que o banco faz (barberium.limpar_mensagem_de_erro), na mesma ordem.
export function limparMensagem(texto) {
  return String(texto ?? '').slice(0, 600)
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[e-mail]')
    .replace(/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/g, '[id]')
    .replace(/[A-Za-z0-9_-]{24,}/g, '[código]')
    .replace(/\+?[0-9][0-9 ().-]{6,}[0-9]/g, '[número]')
    .trim().slice(0, 300);
}

// Código estável para o mesmo erro (FNV-1a de 32 bits em base 36, 6 letras).
export function codigoDoErro(tipo, chamada, status, mensagem) {
  let h = 0x811c9dc5;
  for (const c of `${tipo}|${chamada}|${status}|${mensagem}`) {
    h ^= c.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36).toUpperCase().padStart(6, '0').slice(-6);
}

function navegador() {
  const ua = navigator.userAgent || '';
  const sistema = /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  const nome = [['Edge', /Edg\/(\d+)/], ['Samsung', /SamsungBrowser\/(\d+)/], ['Firefox', /Firefox\/(\d+)/], ['Chrome', /(?:Chrome|CriOS)\/(\d+)/], ['Safari', /Version\/(\d+).*Safari/]]
    .map(([n, r]) => { const m = ua.match(r); return m ? `${n} ${m[1]}` : null; }).find(Boolean) || 'Outro';
  return `${nome} ${sistema}`.trim();
}

function enviar({ tipo, chamada, status, codigo, mensagem }) {
  if (!area || enviados >= LIMITE_POR_PAGINA) return;
  const chave = `${codigo}|${location.pathname}`;
  if (jaEnviados.has(chave)) return;
  jaEnviados.add(chave);
  enviados += 1;
  try {
    fetchOriginal(`${SUPABASE_URL}/rest/v1/rpc/barberium_report_error`, {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
      body: JSON.stringify({
        p_area: area,
        p_barbearia: window.BARBERIUM_TENANT?.barbershopSlug || '',
        p_tipo: tipo,
        p_chamada: chamada || '',
        p_status: status || 0,
        p_codigo: codigo,
        p_mensagem: mensagem,
        p_pagina: location.pathname,
        p_versao: document.querySelector('meta[name="barberium-versao"]')?.content || '',
        p_navegador: navegador(),
      }),
    }).catch(() => {});
  } catch { /* registrar nunca pode virar outro erro */ }
}

// Nome curto da chamada: "barberium_staff_dashboard" para o banco, o caminho para o resto.
function nomeDaChamada(caminho) {
  const c = String(caminho || '').split('?')[0];
  const rpc = c.match(/\/rest\/v1\/rpc\/([a-z0-9_]+)/);
  if (rpc) return rpc[1];
  return c.split('/').slice(0, 4).join('/');
}

// Chamado por quem faz as chamadas ao banco (shared/api.js e o app.js do cliente) quando uma
// falha. Decide se é defeito; se for, guarda o código no erro (erro.codigoRegistro) e registra.
// Devolve o mesmo erro, para quem chamou mostrar o aviso e seguir como antes.
export function anotarFalha(erro, { caminho = '' } = {}) {
  try {
    if (!erro || typeof erro !== 'object' || erro.codigoRegistro) return erro;
    const status = Number(erro.status) || 0;
    const codigoBanco = erro.codigo || erro.data?.code || erro.dados?.code || null;
    const chamada = nomeDaChamada(caminho);
    const doBanco = !chamada.startsWith('/'); // chamada a uma função do banco (rpc)
    let tipo = null;
    if (codigoBanco === 'TEMPO_ESGOTADO') tipo = 'prazo';
    else if (!status && (erro instanceof TypeError || /fetch|network|load failed/i.test(String(erro.message)))) tipo = saindo ? null : 'rede';
    else if (status >= 500) tipo = 'chamada';
    else if (doBanco && status && status !== 401 && codigoBanco && codigoBanco !== 'P0001') tipo = 'chamada';
    if (!tipo) return erro;
    const mensagem = limparMensagem(`${codigoBanco && codigoBanco !== 'TEMPO_ESGOTADO' ? `${codigoBanco}: ` : ''}${erro.message || erro}`);
    const codigo = codigoDoErro(tipo, chamada, status, mensagem);
    erro.codigoRegistro = `E-${codigo}`;
    erro.tipoRegistro = tipo;
    enviar({ tipo, chamada, status, codigo, mensagem });
  } catch { /* nada */ }
  return erro;
}

// Erro de JavaScript (ou promessa sem tratamento) da própria página.
function anotarErroDaPagina(erro, arquivo = '', linha = 0) {
  if (erro && typeof erro === 'object' && ('status' in erro || erro instanceof TypeError && /fetch|network|load failed/i.test(String(erro.message)))) {
    anotarFalha(erro);
    return;
  }
  const texto = String(erro?.message || erro || '');
  if (!texto || /^Script error\.?$/i.test(texto) || /ResizeObserver loop/i.test(texto)) return;
  const onde = arquivo ? ` (${arquivo}${linha ? `:${linha}` : ''})` : '';
  const mensagem = limparMensagem(`${erro?.name && erro.name !== 'Error' ? `${erro.name}: ` : ''}${texto}${onde}`);
  const codigo = codigoDoErro('js', '', 0, mensagem);
  try { if (erro && typeof erro === 'object') { erro.codigoRegistro = `E-${codigo}`; erro.tipoRegistro = 'js'; } } catch { /* nada */ }
  enviar({ tipo: 'js', chamada: '', status: 0, codigo, mensagem });
}

// Liga o registro na página. area: 'cliente', 'equipe' ou 'painel'.
export function ligarRegistro({ area: qual }) {
  if (area) return;
  area = qual;
  window.addEventListener('pagehide', () => { saindo = true; });
  window.addEventListener('beforeunload', () => { saindo = true; });
  window.addEventListener('pageshow', () => { saindo = false; });
  window.addEventListener('error', (e) => {
    // Só os scripts do próprio site (extensões do navegador e outros sites ficam de fora).
    if (e.filename && !e.filename.startsWith(location.origin)) return;
    const arquivo = e.filename ? new URL(e.filename).pathname : '';
    anotarErroDaPagina(e.error || e.message, arquivo, e.lineno);
  });
  window.addEventListener('unhandledrejection', (e) => {
    const motivo = e.reason;
    if (motivo && typeof motivo === 'object' && motivo.codigoRegistro) return; // já registrado
    anotarErroDaPagina(motivo);
  });
}
