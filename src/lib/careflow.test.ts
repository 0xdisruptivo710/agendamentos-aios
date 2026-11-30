import { describe, it, expect } from "vitest";
import { careflowTom, careflowRotulo, careflowFalhou, cruzaSisoComPainel } from "./careflow";

describe("status do espelho Careflow", () => {
  it("classifica os prefixos que o n8n grava", () => {
    expect(careflowTom("OK")).toBe("ok");
    expect(careflowTom("OK: já estava no SISO")).toBe("ok");
    expect(careflowTom("ERRO: 07:00 não está livre na agenda do SISO")).toBe("erro");
    expect(careflowTom("AVISO: gravado mas não apareceu")).toBe("aviso");
    expect(careflowTom(null)).toBe("processando");
  });
  it("só ERRO e AVISO ganham o alerta no calendário", () => {
    expect(careflowFalhou("OK")).toBe(false);
    expect(careflowFalhou(null)).toBe(false);
    expect(careflowFalhou("ERRO: x")).toBe(true);
    expect(careflowFalhou("AVISO: x")).toBe(true);
  });
  it("rótulo tira o prefixo técnico", () => {
    expect(careflowRotulo("ERRO: horário ocupado")).toBe("SISO: NÃO agendado. horário ocupado");
    expect(careflowRotulo("OK: já estava no SISO")).toBe("SISO: já estava agendado ✓");
  });
});

describe("cruzaSisoComPainel", () => {
  const siso = [
    { id: 1, id_paciente: 10, inicio: "2026-12-10T10:00:00", fim: null, status: "A", utm_source: "aios-painel", sumiu_em: null },
    { id: 2, id_paciente: 20, inicio: "2026-12-10T08:00:00", fim: null, status: "A", utm_source: "1", sumiu_em: null },
    { id: 3, id_paciente: 30, inicio: "2026-12-10T09:00:00", fim: null, status: "A", utm_source: null, sumiu_em: "2026-12-01T00:00:00Z" },
  ];
  const painel = [{ careflow_id_paciente: 10, parsedDate: new Date(2026, 11, 10, 10, 0), Cancelamento: null }];
  const linhas = cruzaSisoComPainel(siso, painel, [{ id_paciente: 10, nome: "Ana", telefone: "5511999999999" }]);

  it("esconde o que sumiu do SISO e ordena por horário", () => {
    expect(linhas.map((l) => l.id)).toEqual([2, 1]);
  });
  it("marca o que já está no painel e o que veio do AIOS", () => {
    const ana = linhas.find((l) => l.id === 1)!;
    expect(ana.noPainel).toBe(true);
    expect(ana.origemAios).toBe(true);
    expect(ana.nome).toBe("Ana");
    const recepcao = linhas.find((l) => l.id === 2)!;
    expect(recepcao.noPainel).toBe(false);
    expect(recepcao.nome).toBeNull();
  });
});
