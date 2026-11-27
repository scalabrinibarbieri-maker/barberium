// Barberium · site do cliente · acesso em outro aparelho (etapa 7h, parte 4).
//
// Antes, o remendo client-profile-v12.32.js trocava o perfil sem login por um formulário de nome
// e WhatsApp e tomava o botão "Acessar em outro aparelho". Esse acesso está suspenso no banco
// desde a etapa 0 (qualquer um que soubesse o telefone abria o perfil), então o formulário só
// mostrava um aviso de erro.
// Agora (decisão do dono, 27/10): a barbearia envia pelo WhatsApp, a partir da ficha do cliente,
// um link de uso único que vale 24 horas (endereço do site com ?acesso=código). Ao abrir o link,
// o site troca o código por um acesso ao perfil neste aparelho.

// Abre o perfil pelo código do endereço, se houver. Devolve:
//   null       — o endereço não tem código;
//   'aberto'   — o acesso foi guardado neste aparelho (o código sai do endereço);
//   'invalido' — o link já foi usado, venceu, foi trocado por outro ou não existe (sai do endereço);
//   'erro'     — sem conexão ou outra falha (o código fica, para tentar de novo).
export async function abrirLinkDeAcesso({ rpc, loja, salvarSessao }) {
  const codigo = new URLSearchParams(location.search).get('acesso');
  if (!codigo) return null;
  try {
    const r = await rpc('barberium_customer_redeem_access_link', { p_barbershop_slug: loja, p_token: codigo });
    if (!r?.access_token || !r?.customer) throw new Error('ACCESS_LINK_INVALID');
    salvarSessao({ access_token: r.access_token, customer: r.customer });
    tirarCodigoDoEndereco();
    return 'aberto';
  } catch (e) {
    if (/ACCESS_LINK_INVALID|BARBERSHOP_NOT_FOUND/.test(String(e?.message || e))) {
      tirarCodigoDoEndereco();
      return 'invalido';
    }
    console.error('Link de acesso:', e);
    return 'erro';
  }
}

function tirarCodigoDoEndereco() {
  const url = new URL(location.href);
  url.searchParams.delete('acesso');
  history.replaceState(history.state, '', url.pathname + url.search + url.hash);
}

// Conversa com a barbearia já com o pedido escrito ('' se a unidade não tem WhatsApp).
export function linkPedirAcesso(whatsapp) {
  const digitos = String(whatsapp || '').replace(/\D/g, '');
  if (!digitos) return '';
  return `https://wa.me/${digitos}?text=${encodeURIComponent('Olá! Quero ver meus horários pelo site. Pode me enviar o link de acesso?')}`;
}
