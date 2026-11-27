// Barberium · site do cliente · planos (assinaturas e pacotes) (etapa 7h, parte 3).
//
// Antes, o membership.js fazia isto por fora do app.js:
//   - "Meus planos" no perfil: vigiava o perfil com um MutationObserver, os toques em "Perfil" e o
//     carregamento da página para pôr a seção de novo cada vez que o perfil era redesenhado;
//   - "Usar benefício neste atendimento" na revisão do agendamento: copiava o agendamento ouvindo
//     todos os toques da página (serviço, adicional, profissional, dia e horário) e vigiava a etapa
//     com outro MutationObserver; depois de confirmar, procurava o horário novo até 12 vezes
//     (em uns 6 s) para reservar o benefício.
// Agora o app.js chama mostrarPlanos ao desenhar o perfil e mostrarBeneficio ao desenhar a revisão,
// com o agendamento que ele mesmo guarda. Ao confirmar, reservarBeneficio usa o horário que o
// banco acabou de devolver, sem procurar. Os textos, as regras e as chamadas ao banco são os
// mesmos. O estilo continua em membership.css.

let banco = null; // { rpc, sessao, loja, unidade }, dado pelo app.js em ligarPlanos
let ocupado = false;
let geracao = 0;
let escolhas = [];

const dinheiro = (c) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format((Number(c) || 0) / 100);
const data = (v) => { if (!v) return '—'; const s = String(v).slice(0, 10), [y, m, d] = s.split('-'); return y && m && d ? `${d}/${m}/${y}` : s; };
const esc = (v = '') => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
const situacao = (v) => ({ active: 'Ativo', pending: 'Pendente', paused: 'Pausado', overdue: 'Atrasado', cancelled: 'Cancelado', expired: 'Vencido', paid: 'Pago' })[v] || v;

export function ligarPlanos({ rpc, sessao, loja, unidade }) {
  banco = { rpc, sessao, loja, unidade };
}

// Mesmas mensagens de erro de antes: a do banco, ou "Erro ao carregar".
async function chamar(nome, args = {}) {
  try {
    return await banco.rpc(nome, args);
  } catch (e) {
    if (!e || !('data' in e)) throw e;
    const d = e.data;
    throw new Error(d?.message || d?.error || 'Erro ao carregar');
  }
}

function cartaoDoPlano(m, estado = {}) {
  const allocations = m.credits || [];
  const current = (m.cycles || []).find((c) => ['pending', 'overdue'].includes(c.status)) || (m.cycles || [])[0];
  const requests = estado.action_requests || []; const pausePending = requests.some((r) => r.action_type === 'pause' && r.status === 'pending'); const cancelPending = requests.some((r) => r.action_type === 'cancel' && r.status === 'pending'); const rules = estado.rules || m.rules || {};
  const benefitHtml = allocations.length ? allocations.map((c) => m.plan_type === 'subscription' ? `<div><span>${esc(c.service)}</span><strong>${c.unlimited ? 'Ilimitado no ciclo' : `${c.available} uso${c.available === 1 ? '' : 's'} restante${c.available === 1 ? '' : 's'}`}</strong><small>${c.unlimited ? 'Benefício válido enquanto o ciclo estiver ativo' : `${c.used} realizado${c.used === 1 ? '' : 's'} • ${c.reserved} reservado${c.reserved === 1 ? '' : 's'} neste ciclo`}</small></div>` : `<div><span>${esc(c.service)}</span><strong>${c.unlimited ? 'Ilimitado' : `${c.available} crédito${c.available === 1 ? '' : 's'} dispon${c.available === 1 ? 'ível' : 'íveis'}`}</strong><small>${c.unlimited ? 'Benefício sem quantidade fixa' : `${c.used} usado${c.used === 1 ? '' : 's'} • ${c.reserved} reservado${c.reserved === 1 ? '' : 's'}`}${c.expires_on ? ` • vence ${data(c.expires_on)}` : ''}</small></div>`).join('') : `<div><span>${m.plan_type === 'subscription' ? 'Benefícios' : 'Créditos'}</span><strong>Aguardando pagamento integral</strong><small>O plano só é ativado após a confirmação do pagamento completo.</small></div>`;
  const actionMeta = m.plan_type === 'subscription' ? `${estado.paused_until ? `<span><small>Pausa</small><strong>Até ${data(estado.paused_until)}</strong></span>` : ''}${estado.renewal_blocked ? `<span><small>Cancelamento</small><strong>${estado.cancel_effective_on ? `Programado para ${data(estado.cancel_effective_on)}` : 'Programado'}</strong></span>` : ''}` : '';
  const actions = m.plan_type === 'subscription' && ['active', 'paused', 'overdue'].includes(m.status) ? `<div class="bm-plan-actions">${rules.allow_pause !== false && m.status === 'active' && !pausePending ? `<button class="bm-button secondary" data-bm-pause="${m.id}" data-min="${rules.pause_min_days ?? ''}" data-max="${rules.pause_max_days ?? ''}">Solicitar pausa</button>` : ''}${pausePending ? '<button class="bm-button muted" disabled>Pausa solicitada</button>' : ''}${rules.allow_cancel !== false && !estado.renewal_blocked && !cancelPending ? `<button class="bm-button danger" data-bm-cancel="${m.id}">Solicitar cancelamento</button>` : ''}${cancelPending ? '<button class="bm-button muted" disabled>Cancelamento solicitado</button>' : ''}</div>` : '';
  return `<article class="bm-plan-card"><div class="bm-plan-head"><div><span class="bm-pill ${m.status === 'overdue' ? 'warn' : ''}">${situacao(m.status)}</span><h3>${esc(m.name)}</h3><p>${m.plan_type === 'subscription' ? 'Assinatura por período' : 'Pacote de créditos'} • ${dinheiro(m.price_cents)}</p></div></div><div class="bm-plan-meta"><span><small>${m.plan_type === 'subscription' ? 'Adesão' : 'Compra'}</small><strong>${m.started_at ? data(m.started_at) : 'Aguardando pagamento'}</strong></span>${m.valid_until ? `<span><small>Validade</small><strong>${data(m.valid_until)}</strong></span>` : ''}${m.current_cycle_end ? `<span><small>Ciclo atual até</small><strong>${data(m.current_cycle_end)}</strong></span>` : ''}${current && ['pending', 'overdue'].includes(current.status) ? `<span class="bm-debt"><small>Mensalidade</small><strong>${situacao(current.status)} • vence ${data(current.due_date)}</strong>${current.grace_until && current.status !== 'paid' ? `<em>Tolerância até ${data(current.grace_until)}</em>` : ''}</span>` : ''}${actionMeta}</div><div class="bm-credits">${benefitHtml}</div>${actions}</article>`;
}

function cartaoDaOferta(p, requests, hasType) { const pending = requests.some((r) => r.plan_id === p.id && r.status === 'pending'); return `<article class="bm-offer-card"><span class="bm-pill">${p.plan_type === 'subscription' ? 'Assinatura' : 'Pacote'}</span><h3>${esc(p.name)}</h3>${p.description ? `<p>${esc(p.description)}</p>` : ''}<strong class="bm-price">${dinheiro(p.price_cents)}${p.plan_type === 'subscription' ? '<small>/ciclo</small>' : ''}</strong><div class="bm-benefits">${(p.benefits || []).map((b) => `<span>✓ ${esc(b.service)} — ${b.unlimited ? (p.plan_type === 'subscription' ? 'Ilimitado no ciclo' : 'Créditos ilimitados') : (p.plan_type === 'subscription' ? `até ${b.quantity} uso${b.quantity === 1 ? '' : 's'}/ciclo` : `${b.quantity} crédito${b.quantity === 1 ? '' : 's'}`)}${b.min_days_between ? ` • intervalo ${b.min_days_between}d` : ''}${b.max_per_week ? ` • máx. ${b.max_per_week}/sem` : ''}${b.max_per_month ? ` • máx. ${b.max_per_month}/mês` : ''}</span>`).join('')}</div>${pending ? '<button class="bm-button muted" disabled>Solicitação enviada</button>' : hasType ? '<button class="bm-button muted" disabled>Você já possui um plano deste tipo</button>' : `<button class="bm-button" data-bm-request="${p.id}">Quero este plano</button>`}</article>`; }

// "Meus planos" e as ofertas, no topo do perfil. Chamado pelo app.js cada vez que desenha o perfil.
export async function mostrarPlanos(root) {
  const telaPerfil = document.querySelector('[data-view="profile"]');
  if (!banco || !telaPerfil?.classList.contains('active') || !root || root.querySelector('#bmMembershipSection') || ocupado) return;
  ocupado = true;
  try {
    const { loja, unidade } = banco;
    const session = banco.sessao();
    const plans = await chamar('barberium_public_membership_plans', { p_barbershop_slug: loja, p_unit_slug: unidade });
    let portal = { memberships: [], membership_requests: [] }, states = [];
    if (session?.access_token) {
      await chamar('barberium_customer_refresh_membership_states', { p_barbershop_slug: loja, p_access_token: session.access_token });
      [portal, states] = await Promise.all([
        chamar('barberium_get_customer_portal', { p_barbershop_slug: loja, p_access_token: session.access_token }),
        chamar('barberium_customer_membership_actions_state', { p_barbershop_slug: loja, p_access_token: session.access_token }),
      ]);
    }
    const stateMap = Object.fromEntries((states || []).map((x) => [x.membership_id, x])); const active = portal.memberships || [], requests = portal.membership_requests || []; const section = document.createElement('section'); section.id = 'bmMembershipSection'; section.className = 'bm-membership-section'; const offers = (plans || []).filter((p) => !active.some((m) => m.plan_id === p.id));
    section.innerHTML = `<div class="bm-title"><span>Benefícios</span><h2>Meus planos</h2></div>${session?.access_token ? (active.length ? `<div class="bm-plan-list">${active.map((m) => cartaoDoPlano(m, stateMap[m.id] || {})).join('')}</div>` : '<div class="bm-empty"><strong>Você ainda não possui assinatura ou pacote.</strong><p>Assinaturas aparecem por ciclo; pacotes mostram o saldo de créditos.</p></div>') : '<div class="bm-empty"><strong>Seus planos aparecerão aqui.</strong><p>Seu perfil é reconhecido após o primeiro agendamento neste aparelho.</p></div>'}${offers.length ? `<div class="bm-title bm-offers-title"><span>Disponíveis</span><h2>Assinaturas e pacotes</h2></div><div class="bm-offer-list">${offers.map((p) => cartaoDaOferta(p, requests, active.some((m) => m.plan_type === p.plan_type && ['pending', 'active', 'paused', 'overdue'].includes(m.status)))).join('')}</div>${session?.access_token ? '<p class="bm-note">A solicitação não faz cobrança automática. A barbearia confirma a adesão e o pagamento integral antes de ativar o plano.</p>' : '<p class="bm-note">Faça seu primeiro agendamento para poder solicitar um plano pelo site.</p>'}` : ''}`;
    root.prepend(section);
    section.querySelectorAll('[data-bm-request]').forEach((btn) => btn.onclick = async () => { if (!session?.access_token) return; btn.disabled = true; btn.textContent = 'Enviando…'; try { await chamar('barberium_request_membership', { p_barbershop_slug: loja, p_access_token: session.access_token, p_plan_id: btn.dataset.bmRequest }); btn.textContent = 'Solicitação enviada'; btn.classList.add('muted'); } catch (e) { btn.disabled = false; btn.textContent = 'Quero este plano'; alert(e.message); } });
    section.querySelectorAll('[data-bm-pause]').forEach((btn) => btn.onclick = async () => { const min = Number(btn.dataset.min) || 1, max = Number(btn.dataset.max) || null; const raw = prompt(`Por quantos dias deseja solicitar a pausa?${max ? ` (${min} a ${max} dias)` : ` (mínimo ${min} dia${min === 1 ? '' : 's'})`}`, String(min)); if (raw === null) return; const days = Number(raw); if (!Number.isInteger(days) || days < min || (max && days > max)) { alert('Informe uma duração válida.'); return; } const note = prompt('Observação para a barbearia (opcional):') || ''; btn.disabled = true; try { await chamar('barberium_customer_request_membership_action', { p_barbershop_slug: loja, p_access_token: session.access_token, p_membership_id: btn.dataset.bmPause, p_action_type: 'pause', p_requested_days: days, p_note: note || null }); btn.textContent = 'Pausa solicitada'; btn.classList.add('muted'); } catch (e) { btn.disabled = false; alert(e.message); } });
    section.querySelectorAll('[data-bm-cancel]').forEach((btn) => btn.onclick = async () => { if (!confirm('Enviar solicitação de cancelamento desta assinatura? O ciclo já pago continua válido conforme a regra do plano.')) return; const note = prompt('Observação para a barbearia (opcional):') || ''; btn.disabled = true; try { await chamar('barberium_customer_request_membership_action', { p_barbershop_slug: loja, p_access_token: session.access_token, p_membership_id: btn.dataset.bmCancel, p_action_type: 'cancel', p_requested_days: null, p_note: note || null }); btn.textContent = 'Cancelamento solicitado'; btn.classList.add('muted'); } catch (e) { btn.disabled = false; alert(e.message); } });
  } catch (e) {
    console.error('Barberium planos:', e);
  } finally {
    ocupado = false;
  }
}

// "Usar benefício neste atendimento", na revisão do agendamento, para quem tem plano que cobre.
// agendamento = { serviceId, addonIds, date } do app.js.
export async function mostrarBeneficio(etapa, agendamento) {
  escolhas = [];
  const pedido = ++geracao;
  const confirmar = etapa.querySelector('#confirmBooking');
  const session = banco?.sessao();
  if (!confirmar || etapa.querySelector('#bmBookingBenefit') || !session?.access_token || !agendamento.serviceId || !agendamento.date) return;
  try {
    const { loja, unidade } = banco;
    await chamar('barberium_customer_refresh_membership_states', { p_barbershop_slug: loja, p_access_token: session.access_token });
    const opts = await chamar('barberium_customer_membership_booking_options', { p_barbershop_slug: loja, p_access_token: session.access_token, p_unit_slug: unidade, p_service_id: agendamento.serviceId, p_addon_service_ids: [...agendamento.addonIds], p_date: agendamento.date });
    if (!opts?.length) return;
    // Enquanto o banco respondia, a revisão pode ter sido redesenhada, deixada ou confirmada.
    if (pedido !== geracao || !confirmar.isConnected || confirmar.disabled || etapa.querySelector('#bmBookingBenefit')) return;
    const groups = Object.values(opts.reduce((acc, o) => { const k = o.target_service_id; (acc[k] ??= { target: o.target_service, items: [] }).items.push(o); return acc; }, {}));
    const box = document.createElement('section'); box.id = 'bmBookingBenefit'; box.className = 'bm-booking-benefit';
    box.innerHTML = `<span class="bm-pill">Seu plano</span><h3>Usar benefício neste atendimento</h3><p>O benefício fica reservado agora e só conta como uso quando o atendimento for concluído.</p>${groups.map((g, gi) => `<div class="bm-benefit-choice"><label>${esc(g.target)}</label><select data-bm-benefit-group="${gi}"><option value="">Não usar benefício</option>${g.items.map((o, i) => `<option value="${i}" ${g.items.length === 1 ? 'selected' : ''}>${esc(o.plan)} • ${esc(o.covered_service)} • abate ${dinheiro(o.coverage_cents)}${o.unlimited ? ' • ilimitado' : ` • ${o.available} uso${o.available === 1 ? '' : 's'} disp.`}</option>`).join('')}</select></div>`).join('')}<div id="bmBookingCoverage" class="bm-booking-coverage"></div>`;
    confirmar.closest('.stage-actions')?.before(box);
    const atualizar = () => { escolhas = []; box.querySelectorAll('[data-bm-benefit-group]').forEach((sel, gi) => { if (sel.value !== '') escolhas.push(groups[gi].items[Number(sel.value)]); }); const total = escolhas.reduce((t, x) => t + Number(x.coverage_cents || 0), 0); box.querySelector('#bmBookingCoverage').textContent = total ? `Benefícios selecionados: ${dinheiro(total)} de abatimento no fechamento.` : 'Sem benefício selecionado.'; };
    box.querySelectorAll('select').forEach((x) => x.onchange = atualizar); atualizar();
  } catch (e) {
    console.error('Benefícios do agendamento:', e);
  }
}

// Os benefícios escolhidos na revisão que está na tela (lido quando o cliente toca em confirmar).
export function beneficioEscolhido() {
  return document.querySelector('#bmBookingBenefit') ? [...escolhas] : [];
}

// Reserva os benefícios escolhidos no horário que o banco acabou de criar (ou remarcar).
export async function reservarBeneficio(idDoHorario, lista) {
  const session = banco?.sessao();
  if (!session?.access_token || !idDoHorario || !lista?.length) return;
  for (const o of lista) {
    try {
      await chamar('barberium_customer_reserve_membership_use', { p_barbershop_slug: banco.loja, p_access_token: session.access_token, p_appointment_id: idDoHorario, p_membership_id: o.membership_id, p_benefit_id: o.benefit_id, p_bucket_id: o.bucket_id, p_target_service_id: o.target_service_id });
    } catch (e) {
      console.error('Reserva de benefício:', e);
    }
  }
}
