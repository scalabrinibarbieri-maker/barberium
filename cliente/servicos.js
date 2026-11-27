// Barberium · site do cliente · escolha do serviço (etapa 7h, parte 2).
//
// Antes, o remendo service-cta-v12.38.js fazia três coisas por fora do app.js:
//   - v12.38: a barra "Seu atendimento · Continuar" fixa no rodapé, um "pulo" no serviço tocado
//     e o aviso "Veja também os adicionais abaixo" (vigiando a página com dois MutationObserver
//     e tentando de novo em 250 e 800 ms);
//   - v12.41: o nome em italiano por um instante, de uma lista fixa no código (Corte → Taglio);
//   - v12.46: tirar a duração da escolha do profissional, buscando o catálogo uma terceira vez.
// Agora o app.js chama estas funções quando desenha a etapa; o nome ao selecionar vem do
// cadastro do serviço (catálogo: name_on_select) e a duração é decidida no próprio desenho.
// A barra vem pronta no index.html; o estilo está em cliente/servicos.css.

const $ = (s, r = document) => r.querySelector(s);
let avisoMostrado = false;

const barra = () => $('.v1237-service-cta');

// Barra do rodapé com o serviço escolhido e o total; "Continuar" toca no botão da etapa.
export function mostrarBarra({ nome, total }) {
  const etapa = $('#bookingStage');
  const b = barra();
  if (!etapa || !b) return;
  etapa.classList.add('v1237-service-screen');
  $('[data-v1237-name]', b).textContent = nome || 'Serviço selecionado';
  $('[data-v1237-total]', b).textContent = total || '';
  b.classList.add('show');
  b.setAttribute('aria-hidden', 'false');
}

export function esconderBarra() {
  $('#bookingStage')?.classList.remove('v1237-service-screen');
  const b = barra();
  if (b) {
    b.classList.remove('show');
    b.setAttribute('aria-hidden', 'true');
  }
  $('.v1237-service-hint')?.remove();
}

// Aviso dos adicionais: uma vez por visita, só quando o serviço tem adicionais.
function mostrarAviso() {
  if (avisoMostrado || !$('#bookingStage .addon-section')) return;
  avisoMostrado = true;
  let aviso = $('.v1237-service-hint');
  if (!aviso) {
    aviso = document.createElement('div');
    aviso.className = 'v1237-service-hint';
    aviso.innerHTML = '<span>Veja também os adicionais abaixo</span><b>↓</b>';
    document.body.appendChild(aviso);
  }
  aviso.classList.remove('show');
  void aviso.offsetWidth;
  aviso.classList.add('show');
  setTimeout(() => {
    aviso.classList.remove('show');
    setTimeout(() => aviso.remove(), 220);
  }, 2600);
}

// O nome ao selecionar aparece por cima do nome do serviço e some em menos de um segundo.
function mostrarNomeAoSelecionar(cartao, nome) {
  const titulo = cartao.querySelector('h3');
  const texto = titulo?.parentElement;
  if (!titulo || !texto) return;
  const original = titulo.textContent.trim();
  if (!nome || nome.toLowerCase() === original.toLowerCase()) return;
  texto.querySelector('.v1241-italian-name')?.remove();
  const rotulo = document.createElement('span');
  rotulo.className = 'v1241-italian-name';
  rotulo.textContent = nome;
  rotulo.setAttribute('aria-hidden', 'true');
  texto.appendChild(rotulo);
  cartao.classList.add('v1241-italian');
  requestAnimationFrame(() => rotulo.classList.add('show'));
  setTimeout(() => {
    rotulo.classList.remove('show');
    rotulo.classList.add('out');
    cartao.classList.remove('v1241-italian');
  }, 850);
  setTimeout(() => rotulo.remove(), 1150);
}

// Chamado pelo app.js depois de redesenhar a lista com o serviço tocado já selecionado.
export function aoTocarServico(serviceId, nomeAoSelecionar) {
  const cartao = [...document.querySelectorAll('#bookingStage .choice-service')].find((x) => x.dataset.service === serviceId);
  if (!cartao || !cartao.classList.contains('selected')) return;
  cartao.classList.remove('v1237-pop');
  void cartao.offsetWidth;
  cartao.classList.add('v1237-pop');
  setTimeout(() => cartao.classList.remove('v1237-pop'), 340);
  mostrarAviso();
  setTimeout(() => {
    const atual = [...document.querySelectorAll('#bookingStage .choice-service')].find((x) => x.dataset.service === serviceId);
    if (atual?.classList.contains('selected')) mostrarNomeAoSelecionar(atual, nomeAoSelecionar);
  }, 30);
}

// "Continuar →" da barra faz o mesmo que o botão da etapa (que fica escondido atrás dela).
barra()?.querySelector('.v1237-service-go')?.addEventListener('click', () => {
  document.querySelector('#serviceNext')?.click();
});
