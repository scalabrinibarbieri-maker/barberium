// Barberium · site do cliente · movimento na escolha do profissional (etapa 7h, parte 3).
//
// Antes, o remendo professional-motion-v12.35.js vigiava a etapa com um MutationObserver (e
// tentava de novo em 300 e 900 ms) para: fazer os cartões entrarem um a um quando a lista
// aparece, dar o "pulo" no profissional tocado e mexer a foto de leve com o dedo ou o mouse.
// Agora o app.js chama aoDesenharProfissionais depois de desenhar a lista e esquecerProfissionais
// quando sai da etapa. O estilo está em cliente/profissionais.css.

const reduzido = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true;
// Profissionais da lista que está na tela; a entrada só acontece quando a lista muda.
let telaAtual = '';

function voltarFoto(cartao) {
  const foto = cartao.querySelector('img');
  if (!foto) return;
  foto.style.setProperty('--mx', '0px');
  foto.style.setProperty('--my', '0px');
}

// A foto acompanha o dedo ou o mouse de leve.
function ligarFoto(cartao) {
  const foto = cartao.querySelector('img');
  if (!foto || cartao.dataset.v1235Bound === '1') return;
  cartao.dataset.v1235Bound = '1';
  cartao.addEventListener('pointermove', (e) => {
    if (reduzido) return;
    const r = cartao.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    const fator = e.pointerType === 'mouse' ? 5 : 3;
    foto.style.setProperty('--mx', `${(x * fator).toFixed(2)}px`);
    foto.style.setProperty('--my', `${(y * fator * 0.65).toFixed(2)}px`);
  }, { passive: true });
  cartao.addEventListener('pointerleave', () => voltarFoto(cartao));
  cartao.addEventListener('pointerdown', (e) => {
    if (reduzido) return;
    const r = cartao.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    foto.style.setProperty('--mx', `${(x * 3.4).toFixed(2)}px`);
    foto.style.setProperty('--my', `${(y * 2.2).toFixed(2)}px`);
  }, { passive: true });
}

// Chamado pelo app.js depois de desenhar a lista de profissionais. idTocado = o profissional que
// acabou de ser tocado (a lista é redesenhada com ele selecionado), para o "pulo".
export function aoDesenharProfissionais(etapa, idTocado = null) {
  const cartoes = [...etapa.querySelectorAll('.pro-choice')];
  if (!cartoes.length) {
    telaAtual = '';
    return;
  }
  const chave = cartoes.map((c) => c.dataset.pro || '').join('|');
  if (chave !== telaAtual) {
    telaAtual = chave;
    cartoes.forEach((cartao, i) => {
      cartao.classList.remove('v1235-enter', 'v1235-pop');
      cartao.style.setProperty('--delay', `${i * 105}ms`);
      cartao.style.setProperty('--portrait-delay', `${-(i * 1300)}ms`);
      if (!reduzido) requestAnimationFrame(() => cartao.classList.add('v1235-enter'));
    });
  }
  cartoes.forEach((cartao) => {
    ligarFoto(cartao);
    if (!reduzido && idTocado && cartao.dataset.pro === idTocado && cartao.classList.contains('selected')) {
      cartao.classList.remove('v1235-pop');
      void cartao.offsetWidth;
      cartao.classList.add('v1235-pop');
      setTimeout(() => cartao.classList.remove('v1235-pop'), 400);
    }
  });
}

// A etapa mostrou outra coisa: a próxima vez que a lista aparecer, os cartões entram de novo.
export function esquecerProfissionais() {
  telaAtual = '';
}
