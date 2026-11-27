-- Barberium · vigia diário (etapa 8). Lido na produção em modo só leitura pelo workflow
-- .github/workflows/vigia.yml. Devolve um JSON com:
--   - erros: os erros das últimas 24 horas (barberium.error_log), um por código, com "novo"
--     quando o código apareceu pela primeira vez nessas 24 horas (o banco guarda 90 dias);
--   - tarefas: as tarefas agendadas do banco (pg_cron) que falharam nas últimas 24 horas.
-- Não lê dado de cliente.
select json_build_object(
  'agora', now(),
  'erros', coalesce((
    select json_agg(x order by x.novo desc, x.vezes desc)
    from (
      select e.codigo, min(e.area) as area, min(e.tipo) as tipo, min(e.mensagem) as mensagem,
             string_agg(distinct coalesce(b.name, '(sem barbearia)'), ', ') as barbearias,
             string_agg(distinct nullif(e.pagina, ''), ', ') as paginas,
             sum(e.vezes) filter (where e.ultima > now() - interval '24 hours')::int as vezes,
             max(e.ultima) as ultima,
             min(e.primeira) > now() - interval '24 hours' as novo
      from barberium.error_log e
      left join public.barbershops b on b.id = e.barbershop_id
      where e.codigo in (select codigo from barberium.error_log where ultima > now() - interval '24 hours')
      group by e.codigo
    ) x
  ), '[]'::json),
  'tarefas', coalesce((
    select json_agg(json_build_object('tarefa', j.jobname, 'falhas', f.falhas, 'ultima', f.ultima, 'mensagem', f.mensagem) order by j.jobname)
    from (
      select d.jobid, count(*)::int as falhas, max(d.end_time) as ultima, left(max(d.return_message), 200) as mensagem
      from cron.job_run_details d
      where d.status = 'failed' and d.start_time > now() - interval '24 hours'
      group by d.jobid
    ) f
    join cron.job j on j.jobid = f.jobid
  ), '[]'::json)
);
