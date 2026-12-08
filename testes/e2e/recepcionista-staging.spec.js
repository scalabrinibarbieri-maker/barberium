import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { criarTransporteStaging } from '../../recepcionista/transporte-staging.mjs';
import { criarGatewayConsulta } from '../../recepcionista/agenda-consulta.mjs';
test('recepcionista 10C3: limites do transporte staging',()=>{
 execFileSync(process.execPath,['--test',fileURLToPath(new URL('../unit/recepcionista-10c3.test.mjs',import.meta.url))],{stdio:'inherit'});
});
test('recepcionista 10C3: catálogo e horários reais de staging, sem escrita',async()=>{
 const instancias=[{instancia:'aurora',shop:'barbearia-aurora',unit:'centro'},{instancia:'scalabrini',shop:'scalabrini-barbieri',unit:'braganca-paulista'}];
 const gateway=criarGatewayConsulta({ambiente:'teste',instancias,rpc:criarTransporteStaging({ambiente:'teste'})});
 const a=await gateway.consultar('aurora',{tipo:'catalogo'}),b=await gateway.consultar('scalabrini',{tipo:'catalogo'});
 expect(a.codigo).toBe('catalogo');expect(b.codigo).toBe('catalogo');
 expect(a.profissionais.length).toBeGreaterThan(0);expect(b.profissionais.length).toBeGreaterThan(0);
 const s=a.servicos.find(s=>s.opcoes.length);expect(s).toBeTruthy();const p=s.opcoes[0].profissional;
 const partes=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(Date.now()+86400000));
 const data=['year','month','day'].map(k=>partes.find(x=>x.type===k).value).join('-');
 const acao={tipo:'horarios',profissional:p,servico:s.id,adicionais:[],data};
 expect(await gateway.consultar('scalabrini',acao)).toEqual({codigo:'opcao_indisponivel'});
 const horas=await gateway.consultar('aurora',acao);expect(horas.codigo).toBe('horarios');expect(horas.data).toBe(data);expect(Array.isArray(horas.horarios)).toBe(true);
 expect(await gateway.consultar('aurora',{tipo:'agendar'})).toEqual({codigo:'operacao_bloqueada'});
});
