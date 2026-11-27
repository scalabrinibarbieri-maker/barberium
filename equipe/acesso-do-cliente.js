// Barberium · ADM envia ao cliente o link de acesso ao site (etapa 7h, parte 4).
//
// Na ficha do cliente, "Enviar acesso ao site" gera um link de uso único, que vale 24 horas, e
// prepara a mensagem para o WhatsApp do cliente (o número do cadastro). Ao abrir o link no
// celular ou computador, o cliente vê os horários dele no site, sem senha. Gerar outro link tira
// o valor do anterior que ainda não foi usado.

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));

// Endereço do site do cliente desta barbearia com o código (no site de teste, com a barbearia).
function linkDeAcesso(codigo) {
  const url = new URL('./', location.origin + '/');
  const t = window.BARBERIUM_TENANT;
  if (t?.enderecoDeTeste) url.searchParams.set('barbearia', t.barbershopSlug);
  url.searchParams.set('acesso', codigo);
  return url.toString();
}

// c: ficha do cliente ({id, name, phone}). ctx: funções do team.js ({openModal, toast, rpc}).
export function abrirAcessoDoCliente(c, { openModal, toast, rpc }) {
  openModal('ACESSO AO SITE', c.name, `
    <p class="campaign-help">O cliente recebe pelo WhatsApp um link para ver e marcar os horários dele no site, neste ou em outro aparelho, sem senha. O link vale por 24 horas e só pode ser usado uma vez. Mande só para o número do próprio cliente.</p>
    <button id="acessoClienteGerar" class="gold-btn" type="button" style="width:100%">Gerar link de acesso</button>
    <p class="form-error" id="acessoClienteErro"></p>
    <div id="acessoClienteResultado"></div>`);
  const $ = (id) => document.getElementById(id);
  $('acessoClienteGerar').addEventListener('click', async () => {
    const botao = $('acessoClienteGerar');
    botao.disabled = true;
    botao.textContent = 'Gerando…';
    $('acessoClienteErro').textContent = '';
    try {
      const r = await rpc('barberium_staff_customer_access_link', { p_customer_id: c.id });
      const link = linkDeAcesso(r.code);
      const primeiro = String(r.customer_name || c.name || '').split(/\s+/)[0];
      const texto = `Olá, ${primeiro}! Este é o seu link para ver e marcar seus horários na ${r.barbershop_name} pelo site:\n${link}\n\nEle vale por 24 horas e só pode ser usado uma vez. Se vencer, é só pedir outro.`;
      const whats = r.whatsapp ? `https://wa.me/${r.whatsapp}?text=${encodeURIComponent(texto)}` : `https://wa.me/?text=${encodeURIComponent(texto)}`;
      botao.style.display = 'none';
      $('acessoClienteResultado').innerHTML = `
        <p class="campaign-help">Link pronto. ${r.whatsapp ? 'Toque em "Enviar pelo WhatsApp" para abrir a conversa com o cliente.' : 'Este cliente não tem WhatsApp no cadastro: escolha a conversa ao enviar.'}</p>
        <textarea id="acessoClienteTexto" readonly rows="7" style="width:100%;border:1px solid rgba(255,255,255,.09);background:#07160f;color:var(--text);border-radius:12px;padding:11px;font-size:12px">${esc(texto)}</textarea>
        <a class="gold-btn" style="display:block;text-align:center;text-decoration:none;margin-top:10px" href="${esc(whats)}" target="_blank" rel="noopener">Enviar pelo WhatsApp</a>
        <button id="acessoClienteCopiar" class="soft-btn" type="button" style="width:100%;margin-top:8px">Copiar mensagem</button>`;
      $('acessoClienteCopiar').onclick = async () => {
        try { await navigator.clipboard.writeText(texto); toast('Mensagem copiada.'); } catch { $('acessoClienteTexto').select(); toast('Selecione e copie a mensagem.'); }
      };
    } catch (err) {
      $('acessoClienteErro').textContent = err.message || 'Não foi possível gerar o link.';
      botao.disabled = false;
      botao.textContent = 'Gerar link de acesso';
    }
  });
}
