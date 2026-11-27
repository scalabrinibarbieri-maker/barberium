#!/usr/bin/env python3
"""Vigia diário do Barberium (etapa 8): lê o JSON de vigia.sql e escreve o resumo.

Uso: resumo.py vigia.json

Sai com código 1 (o GitHub manda e-mail de "falhou") quando, nas últimas 24 horas:
  - apareceu um erro novo (código que o banco ainda não tinha visto), fora os de "sem internet";
  - alguma tarefa agendada do banco falhou.
Erros que já vinham acontecendo entram no resumo, mas não disparam o e-mail de novo.
"""
import json
import os
import sys
from datetime import datetime, timezone, timedelta

BRASILIA = timezone(timedelta(hours=-3))
TIPOS = {"js": "erro na página", "chamada": "erro do banco", "rede": "sem internet", "prazo": "demorou demais"}
AREAS = {"cliente": "site do cliente", "equipe": "Área da Equipe", "painel": "painel"}


def hora(v):
    try:
        return datetime.fromisoformat(str(v).replace("Z", "+00:00")).astimezone(BRASILIA).strftime("%d/%m %H:%M")
    except ValueError:
        return str(v)


def main():
    with open(sys.argv[1], encoding="utf-8") as f:
        texto = f.read().strip()
    if not texto:
        sys.exit("ERRO: o vigia não conseguiu ler a produção.")
    dados = json.loads(texto)
    erros, tarefas = dados.get("erros") or [], dados.get("tarefas") or []
    novos = [e for e in erros if e.get("novo") and e.get("tipo") != "rede"]
    linhas = [f"## Vigia diário · {hora(dados.get('agora'))} (Brasília)", ""]
    if not erros and not tarefas:
        linhas.append("Nenhum erro e nenhuma tarefa com falha nas últimas 24 horas.")
    if erros:
        linhas += [f"### Erros nas últimas 24 horas: {len(erros)} ({len(novos)} novo{'s' if len(novos) != 1 else ''})", "",
                   "| Código | Novo? | Onde | Tipo | Vezes | Última | Mensagem |", "| --- | --- | --- | --- | --- | --- | --- |"]
        for e in erros[:25]:
            onde = f"{AREAS.get(e.get('area'), e.get('area'))} · {e.get('barbearias')} · {e.get('paginas')}"
            msg = str(e.get("mensagem", "")).replace("|", "/")[:160]
            linhas.append(f"| E-{e.get('codigo')} | {'sim' if e.get('novo') else 'não'} | {onde} | {TIPOS.get(e.get('tipo'), e.get('tipo'))} | {e.get('vezes')} | {hora(e.get('ultima'))} | {msg} |")
        linhas.append("")
    if tarefas:
        linhas += ["### Tarefas agendadas do banco com falha", "", "| Tarefa | Falhas | Última | Mensagem |", "| --- | --- | --- | --- |"]
        for t in tarefas:
            linhas.append(f"| {t.get('tarefa')} | {t.get('falhas')} | {hora(t.get('ultima'))} | {str(t.get('mensagem', '')).replace('|', '/')[:160]} |")
        linhas.append("")
    linhas.append("Detalhes no painel do dono: https://barberium.pages.dev/painel/")
    resumo = "\n".join(linhas)
    print(resumo)
    caminho = os.environ.get("GITHUB_STEP_SUMMARY")
    if caminho:
        with open(caminho, "a", encoding="utf-8") as f:
            f.write(resumo + "\n")
    if novos or tarefas:
        motivo = []
        if novos:
            motivo.append(f"{len(novos)} erro(s) novo(s)")
        if tarefas:
            motivo.append(f"{len(tarefas)} tarefa(s) do banco com falha")
        print(f"::error::Vigia: {' e '.join(motivo)} nas últimas 24 horas. Veja o resumo.")
        sys.exit(1)


if __name__ == "__main__":
    main()
