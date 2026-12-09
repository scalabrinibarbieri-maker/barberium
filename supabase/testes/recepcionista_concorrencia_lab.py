#!/usr/bin/env python3
"""10C9A: teste multissessão no Postgres descartável reconstruído pelo CI.
Não é migration, servidor ou transporte de produção. Usa somente dados fictícios.
"""
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import tempfile
import time
import sys

URL = 'postgresql://postgres@127.0.0.1:55432/postgres'
PASTA = Path(__file__).resolve().parent
SCHEMA = 'rec_lab_10c9'
PREFIXO = f'rec10c9_{os.getpid()}_'
PSQL = os.environ.get('PSQL', 'psql')
ENV = {k: v for k, v in os.environ.items() if not k.startswith('PG')}
ENV.update(PGCONNECT_TIMEOUT='5', PGOPTIONS='-c statement_timeout=25000 -c lock_timeout=20000 -c idle_in_transaction_session_timeout=30000')


def literal(valor):
    return "'" + str(valor).replace("'", "''") + "'"


def comando():
    return [PSQL, URL, '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-f', '-']


def consulta(sql, *, falha=None, nome='controle'):
    r = subprocess.run(comando(), input=sql + '\n', text=True, capture_output=True,
                       env={**ENV, 'PGAPPNAME': PREFIXO + nome}, timeout=35)
    if falha is not None:
        if r.returncode == 0 or falha not in r.stderr:
            raise RuntimeError('erro esperado não confirmado: ' + falha)
        return None
    if r.returncode:
        raise RuntimeError('psql falhou: ' + r.stderr[-1800:])
    return r.stdout.strip()


def exigir(condicao, descricao):
    if not condicao:
        raise RuntimeError(descricao)
    print('  ✓ ' + descricao, flush=True)


def esperar(sql, descricao):
    limite = time.monotonic() + 12
    while time.monotonic() < limite:
        if consulta(sql) == 't':
            return
        time.sleep(0.15)
    raise RuntimeError('tempo esgotado: ' + descricao)


class Sessao:
    def __init__(self, nome, pasta):
        self.nome = PREFIXO + nome
        self.saida = pasta / (nome + '.out')
        self.erro = pasta / (nome + '.err')
        with self.saida.open('w') as out, self.erro.open('w') as err:
            self.p = subprocess.Popen(comando(), stdin=subprocess.PIPE, stdout=out, stderr=err,
                                      text=True, env={**ENV, 'PGAPPNAME': self.nome})

    def enviar(self, sql):
        self.p.stdin.write(sql + '\n')
        self.p.stdin.flush()

    def concluir(self, sql='', falha=None):
        if sql:
            self.enviar(sql)
        self.p.stdin.close()
        status = self.p.wait(timeout=35)
        erro = self.erro.read_text()
        if falha is not None:
            exigir(status != 0 and falha in erro, 'conexão concorrente recusada após revogação')
            return None
        if status:
            raise RuntimeError('sessão concorrente falhou: ' + erro[-1800:])
        return self.saida.read_text().strip()

    def fechar(self):
        if self.p.poll() is None:
            self.p.kill()
            self.p.wait(timeout=5)
        if not self.p.stdin.closed:
            self.p.stdin.close()


def aguardar_transacao(a):
    esperar("select exists(select 1 from pg_stat_activity where application_name=" + literal(a.nome)
            + " and state='idle in transaction' and (query like 'select rec_lab_10c9.rec_lab_executar(%' or query like 'update rec_lab_10c9.rec_lab_vinculos%'));", 'primeira sessão não chegou ao ponto de espera')


def aguardar_bloqueio(a, b):
    esperar("select exists(select 1 from pg_stat_activity a, pg_stat_activity b where a.application_name="
            + literal(a.nome) + " and b.application_name=" + literal(b.nome)
            + " and a.pid=any(pg_blocking_pids(b.pid)));", 'segunda sessão não aguardou o bloqueio da primeira')
    print('  ✓ bloqueio entre conexões independentes observado', flush=True)


def estrutura_sql():
    # Reutiliza literalmente a fronteira aprovada em 10C8; apenas torna suas tabelas
    # compartilhadas no schema descartável. Mudanças futuras no formato falham cedo.
    fonte = (PASTA / '19_recepcionista_transacao_lab.sql').read_text()
    marcador = '-- Cenários de integração com as funções reais, dados fictícios e rollback do runner.'
    if fonte.count(marcador) != 1:
        raise RuntimeError('formato do ensaio 10C8 mudou; revisar adaptação multissessão')
    ddl = fonte.split(marcador)[0]
    if ddl.count('create temp table ') != 2 or ddl.count(' on commit drop;') != 2:
        raise RuntimeError('estrutura do ensaio 10C8 mudou')
    ddl = ddl.replace('pg_temp', SCHEMA).replace('create temp table ', 'create table ').replace(' on commit drop;', ';')
    # As declarações originais das tabelas são não qualificadas.
    ddl = ddl.replace('create table rec_lab_', f'create table {SCHEMA}.rec_lab_').replace(
        'references rec_lab_vinculos', f'references {SCHEMA}.rec_lab_vinculos')
    if 'create temp' in ddl or 'pg_temp' in ddl:
        raise RuntimeError('DDL ainda depende de objetos temporários')
    return ddl


def main():
    if sys.argv[1:] != ['--url', URL]:
        raise SystemExit('10C9A: recusado; somente a URL literal do PostgreSQL descartável do CI')
    # Confirma o cluster criado por reconstruir.sh antes de qualquer escrita.
    marca = Path('/tmp/barberium-pg-datadir').read_text().strip()
    if not re.fullmatch(r'/tmp/barberium-pg\.[A-Za-z0-9]+', marca):
        raise RuntimeError('marcador de cluster descartável inválido')
    info = consulta("select current_setting('data_directory') || '|' || inet_server_addr()::text || '|' || inet_server_port() || '|' || current_user;")
    if info != marca + '|127.0.0.1/32|55432|postgres' and info != marca + '|127.0.0.1|55432|postgres':
        raise RuntimeError('conexão não corresponde ao cluster descartável')
    exigir(consulta("select exists(select 1 from staging_meta.ambiente where chave='ambiente' and valor='teste');") == 't', 'marca de dados fictícios presente')
    token = secrets.token_hex(32)
    token_sql = literal(token)
    ddl = estrutura_sql()
    harness = (PASTA / '_harness.sql').read_text()
    criado = False
    sessoes = []
    try:
        setup = f"""begin;
create schema {SCHEMA};
revoke all on schema {SCHEMA} from public, anon, authenticated, service_role;
{ddl}
alter table {SCHEMA}.rec_lab_vinculos enable row level security;
alter table {SCHEMA}.rec_lab_confirmacoes enable row level security;
revoke all on all tables in schema {SCHEMA} from public, anon, authenticated, service_role;
revoke all on all functions in schema {SCHEMA} from public, anon, authenticated, service_role;
{harness}
create table {SCHEMA}.fixture (dados jsonb not null);
revoke all on {SCHEMA}.fixture from public, anon, authenticated, service_role;
alter table {SCHEMA}.fixture enable row level security;
do $$
declare
 s uuid:=pg_temp.barbearia('scalabrini-barbieri');
 u uuid:=pg_temp.unidade('scalabrini-barbieri');
 c uuid:=pg_temp.cliente('scalabrini-barbieri',3);
 p uuid:=pg_temp.profissional('scalabrini-barbieri','vinicius-nunes');
 serv uuid:=pg_temp.servico('scalabrini-barbieri','corte');
 dia date:=pg_temp.dia_util(12); hora time;
 v uuid:=gen_random_uuid(); acao jsonb; req uuid;
begin
 perform pg_temp.sistema();
 hora:=pg_temp.primeiro_horario('scalabrini-barbieri','braganca-paulista',p,serv,dia);
 if hora is null then raise exception 'fixture sem horário livre'; end if;
 insert into public.customer_access_tokens(customer_id,token_hash) values(c,extensions.digest({token_sql},'sha256'));
 insert into {SCHEMA}.rec_lab_vinculos(id,versao,shop,unidade,cliente,telefone,token_hash,expira)
 select v,gen_random_uuid(),s,u,c,phone_e164,extensions.digest({token_sql},'sha256'),clock_timestamp()+interval '1 hour' from public.customers where id=c;
 acao:=jsonb_build_object('tipo','agendar','profissional',p,'servico',serv,'adicionais','[]'::jsonb,'data',dia,'hora',hora);
 req:={SCHEMA}.rec_lab_confirmar(v,acao);
 insert into {SCHEMA}.fixture values(jsonb_build_object('vinculo',v,'req',req,'acao',acao,'cliente',c,'antes',(select count(*) from public.appointments where customer_id=c)));
end $$;
commit;
select dados from {SCHEMA}.fixture;
"""
        dados_raw = consulta(setup)
        criado = True
        dados = json.loads(dados_raw)
        v, req, acao, cliente = dados['vinculo'], dados['req'], dados['acao'], dados['cliente']
        exigir(consulta(f"select not exists(select 1 from unnest(array['anon','authenticated','service_role']) as r(papel) where has_schema_privilege(papel,{literal(SCHEMA)},'USAGE') or has_function_privilege(papel,{literal(SCHEMA+'.rec_lab_executar(uuid,uuid,text,jsonb)')},'EXECUTE'));") == 't', 'schema e função não concedidos a papéis da API')

        def executar(req_id, operacao):
            return f"select {SCHEMA}.rec_lab_executar({literal(v)},{literal(req_id)},{token_sql},{literal(json.dumps(operacao,separators=(',',':')))}::jsonb);"

        with tempfile.TemporaryDirectory(prefix='barberium-rec10c9-') as tmp:
            pasta = Path(tmp)
            # A escreve e mantém a transação aberta; B tenta repetir o mesmo ID.
            a = Sessao('replay_a', pasta); sessoes.append(a)
            b = Sessao('replay_b', pasta); sessoes.append(b)
            a.enviar('begin;\n' + executar(req, acao))
            aguardar_transacao(a)
            b.enviar(executar(req, acao))
            aguardar_bloqueio(a, b)
            r1 = json.loads(a.concluir('commit;'))
            r2 = json.loads(b.concluir())
            exigir(r1 == r2 and r1.get('codigo') == 'confirmada' and 'access_token' not in r1, 'replay concorrente devolve o mesmo resultado sem token')
            ap = r1['agendamento']
            exigir(consulta(f"select count(*) from public.appointments where customer_id={literal(cliente)};") == str(dados['antes']+1), 'apenas um agendamento gravado')
            exigir(consulta(f"select (resultado->>'agendamento'={literal(ap)}) from {SCHEMA}.rec_lab_confirmacoes where id={literal(req)};") == 't', 'diário e agenda confirmados juntos')

            # Revogação segura: a transação que revoga vence a tentativa concorrente.
            cancelar = {'tipo':'cancelar','agendamento':ap}
            req2 = consulta(f"select {SCHEMA}.rec_lab_confirmar({literal(v)},{literal(json.dumps(cancelar))}::jsonb);")
            a = Sessao('revogar_a', pasta); sessoes.append(a)
            b = Sessao('revogar_b', pasta); sessoes.append(b)
            a.enviar(f'begin;\nupdate {SCHEMA}.rec_lab_vinculos set revogado=true where id={literal(v)};')
            aguardar_transacao(a)
            b.enviar(executar(req2, cancelar))
            aguardar_bloqueio(a, b)
            a.concluir('commit;')
            b.concluir(falha='REC_NAO_AUTORIZADO')
            exigir(consulta(f"select status='confirmed' from public.appointments where id={literal(ap)};") == 't', 'cancelamento bloqueado não altera agenda')
            exigir(consulta(f"select resultado is null from {SCHEMA}.rec_lab_confirmacoes where id={literal(req2)};") == 't', 'cancelamento bloqueado não consome confirmação')
        print('10C9A: ensaio multissessão concluído.', flush=True)
        # 10C9B: mesma transação real, agora chamada por um processo Node.
        # Usa a autorização de fixture; não é uma restauração de vínculo real.
        def via_node(req_id, operacao, credencial=token):
            entrada = json.dumps(dict(vinculo=v, confirmacao=req_id, token=credencial, acao=operacao))
            r = subprocess.run(['node', str(PASTA / 'recepcionista_transporte_lab.mjs')],
                               input=entrada, text=True, capture_output=True,
                               env=ENV, timeout=45)
            if r.returncode:
                raise RuntimeError('transporte Node de laboratório falhou')
            try:
                return json.loads(r.stdout)
            except (ValueError, TypeError):
                raise RuntimeError('resposta Node inválida') from None

        # A revogação permanece ativa na primeira tentativa.
        exigir(via_node(req2, cancelar) == {'codigo':'indeterminada'}, '10C9B: transporte não confirma escrita revogada')
        exigir(consulta(f"select status='confirmed' from public.appointments where id={literal(ap)};") == 't', '10C9B: agenda preservada após recusa')
        # Novo vínculo/versão emitido pelo fixture confiável para os demais casos.
        consulta(f"update {SCHEMA}.rec_lab_vinculos set revogado=false, versao=gen_random_uuid(), expira=clock_timestamp()+interval '1 hour' where id={literal(v)};")
        # O horário do fixture 10C9A retorna HH:MM:SS; o contrato Node usa HH:MM.
        dia2 = consulta('begin;\n' + harness + '\nselect pg_temp.dia_util(16);\nrollback;').splitlines()[-1]
        hora2 = consulta('begin;\n' + harness + f"\nselect pg_temp.primeiro_horario('scalabrini-barbieri','braganca-paulista',{literal(acao['profissional'])},{literal(acao['servico'])},{literal(dia2)});\nrollback;").splitlines()[-1]
        exigir(bool(re.fullmatch(r'\d{2}:\d{2}:00', hora2)), '10C9B: horário fictício de reagendamento disponível')
        mudar = {**acao, 'tipo':'reagendar', 'agendamento':ap, 'data':dia2, 'hora':hora2[:5]}
        def confirmar_node(operacao):
            return consulta(f"select {SCHEMA}.rec_lab_confirmar({literal(v)},{literal(json.dumps(operacao))}::jsonb);")
        req3 = confirmar_node(mudar)
        exigir(via_node(req3, mudar, '00'*32)=={'codigo':'indeterminada'}, '10C9B: token incorreto não confirma escrita')
        exigir(via_node(req3, mudar)=={'codigo':'confirmada','agendamento':ap}, '10C9B: reagendamento real pelo transporte Node')
        exigir(via_node(req3, mudar)=={'codigo':'confirmada','agendamento':ap}, '10C9B: repetição exata recupera o resultado')
        exigir(consulta(f"select (starts_at at time zone 'America/Sao_Paulo')::date={literal(dia2)}::date from public.appointments where id={literal(ap)};")=='t', '10C9B: data alterada no banco')
        req4 = confirmar_node(cancelar)
        exigir(via_node(req4,cancelar)=={'codigo':'confirmada','agendamento':ap}, '10C9B: cancelamento real pelo transporte Node')
        exigir(consulta(f"select status='cancelled' from public.appointments where id={literal(ap)};")=='t', '10C9B: cancelamento persistido')
        # Um agendamento novo usa um dia distinto, sem depender da política de reutilização.
        dia3 = consulta('begin;\n' + harness + '\nselect pg_temp.dia_util(20);\nrollback;').splitlines()[-1]
        hora3 = consulta('begin;\n' + harness + f"\nselect pg_temp.primeiro_horario('scalabrini-barbieri','braganca-paulista',{literal(acao['profissional'])},{literal(acao['servico'])},{literal(dia3)});\nrollback;").splitlines()[-1]
        exigir(bool(re.fullmatch(r'\d{2}:\d{2}:00', hora3)), '10C9B: horário fictício de agendamento disponível')
        novo = {**acao, 'data':dia3, 'hora':hora3[:5]}
        req5 = confirmar_node(novo)
        resultado = via_node(req5,novo)
        exigir(resultado.get('codigo')=='confirmada' and resultado.get('agendamento')!=ap, '10C9B: agendamento real pelo transporte Node')
        exigir(via_node(req5,novo)==resultado, '10C9B: agendamento repetido devolve o mesmo ID')
        exigir(consulta(f"select count(*) from public.appointments where customer_id={literal(cliente)} and id={literal(resultado['agendamento'])} and status='confirmed';")=='1', '10C9B: novo agendamento confirmado no banco')
        req6 = confirmar_node(novo)
        exigir(via_node(req6,novo)=={'codigo':'indeterminada'}, '10C9B: segunda confirmação para horário ocupado não é confirmada')
        exigir(consulta(f"select resultado is null from {SCHEMA}.rec_lab_confirmacoes where id={literal(req6)};")=='t', '10C9B: diário não confirma conflito de horário')
        print('10C9B: ponte Node/PostgreSQL concluída.', flush=True)
    finally:
        for sessao in sessoes:
            sessao.fechar()
        if criado:
            consulta(f'drop schema {SCHEMA} cascade;')
        # O banco inteiro é descartado pelo CI. Não se apagam dados por critérios amplos.


if __name__ == '__main__':
    main()
