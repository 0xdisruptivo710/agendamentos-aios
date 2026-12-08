import { describe, it, expect } from "vitest";
import {
  FILTROS_VAZIOS, QUEM_IA, QUEM_PAINEL_SEM_NOME, QUEM_WTS_SEM_NOME, SEM_UNIDADE, VAZIO,
  colunasExport, descreverFiltros, filtrarLinhas, formatarTelefone, montarLinhas, nomeArquivo,
  opcoesDeFiltro, quemAgendou, resumir,
  type AgendamentoRelatorio, type FiltrosRelatorio,
} from "./relatorio-agenda";

// Terça 08/12/2026 12:00 como "agora".
const AGORA = new Date(2026, 11, 8, 12, 0);
const CANAIS = { "5515991511317": "Vila Helena", "5515997116967": "Santa Rosália" };

const filtros = (over: Partial<FiltrosRelatorio> = {}): FiltrosRelatorio => ({
  de: "", ate: "", ...FILTROS_VAZIOS, ...over,
});

const BASE: AgendamentoRelatorio[] = [
  // 1: IA marcou, paciente respondeu ao bot que veio
  { id: 1, created_at: "2026-12-01T10:00:00-03:00", parsedDate: new Date(2026, 11, 3, 9, 0),
    Nome: "Ana Souza", "Número": "15991112222", Agendou: "IA V3", "Confirmação": "OK",
    Presenca: "Compareceu", Comparecimento_Resposta: "sim", Canal: "5515991511317",
    Tipo: "Avaliação", Origem: "Particular" },
  // 2: colaborador pelo WhatsApp (sem nome gravado), recepção lançou a falta
  { id: 2, created_at: "2026-12-02T10:00:00-03:00", parsedDate: new Date(2026, 11, 4, 9, 0),
    Nome: "Bruno Lima", "Número": "5515993334444", "Confirmação": "OK",
    Presenca: "Faltou (não justificada)", Canal: "5515997116967" },
  // 3: Mathilde pelo WhatsApp (nome gravado pelo n8n), paciente desmarcou
  { id: 3, created_at: "2026-12-05T10:00:00-03:00", parsedDate: new Date(2026, 11, 9, 9, 0),
    Nome: "Carla Dias", "Número": "15995556666", "Confirmação": "OK",
    Responsavel_Agendamento: "Mathilde", Cancelamento: "viagem", Canal: "5515991511317",
    Tipo: "Avaliação", Origem: "Convênio" },
  // 4: recepção pelo painel, consulta passou e ninguém lançou
  { id: 4, created_at: "2026-12-06T10:00:00-03:00", parsedDate: new Date(2026, 11, 7, 9, 0),
    Nome: "Débora Reis", "Número": "15997778888", Canal: "" },
  // 5: IA, bot perguntou e ninguém respondeu
  { id: 5, created_at: "2026-12-06T11:00:00-03:00", parsedDate: new Date(2026, 11, 8, 9, 0),
    Nome: "Érico Paz", "Número": "15990001111", Agendou: "IA V3",
    Comparecimento_Perguntado_Em: "2026-12-08T10:00:00-03:00", Canal: "5515991511317" },
  // 6: IA, consulta futura; Cancelamento "" é o que o n8n deixa ao remarcar
  { id: 6, created_at: "2026-12-08T09:00:00-03:00", parsedDate: new Date(2026, 11, 10, 15, 0),
    Nome: "Fábio Luz", "Número": "15992223333", Agendou: "IA V3", Cancelamento: "",
    Canal: "5515997116967" },
  // 7: falta justificada com texto
  { id: 7, created_at: "2026-12-01T12:00:00-03:00", parsedDate: new Date(2026, 11, 2, 9, 0),
    Nome: "Gil Sá", "Número": "15994445555", "Confirmação": "OK",
    Presenca: "Faltou (justificada)", Justificativa: "atestado", Canal: "5515991511317" },
];

const linhas = () => montarLinhas(BASE, { canais: CANAIS, now: AGORA });
const ids = (f: Partial<FiltrosRelatorio>) => filtrarLinhas(linhas(), filtros(f)).map((l) => l.id);

describe("quemAgendou", () => {
  it("IA quando a coluna Agendou traz 'IA V3'", () => {
    expect(quemAgendou({ Agendou: "IA V3", "Confirmação": "OK" })).toEqual({ nome: QUEM_IA, tipo: "ia" });
  });
  it("nome do colaborador vence quando está gravado", () => {
    expect(quemAgendou({ Responsavel_Agendamento: " Mathilde ", "Confirmação": "OK" }))
      .toEqual({ nome: "Mathilde", tipo: "pessoa" });
  });
  it("'IA' escrito no responsável continua sendo a IA, não um colaborador", () => {
    expect(quemAgendou({ Responsavel_Agendamento: "IA V3" }).tipo).toBe("ia");
  });
  it("não confunde nome que começa com 'Ia' com a IA", () => {
    expect(quemAgendou({ Responsavel_Agendamento: "Iara" })).toEqual({ nome: "Iara", tipo: "pessoa" });
  });
  it("Confirmação OK sem nome = equipe pelo WhatsApp", () => {
    expect(quemAgendou({ "Confirmação": "OK" })).toEqual({ nome: QUEM_WTS_SEM_NOME, tipo: "wts" });
  });
  it("linha sem nada = recepção pelo painel", () => {
    expect(quemAgendou({})).toEqual({ nome: QUEM_PAINEL_SEM_NOME, tipo: "painel" });
  });
  it("'Sim' do Paciente agendou? não vira IA", () => {
    expect(quemAgendou({ Agendou: "Sim" }).tipo).toBe("painel");
  });
});

describe("formatarTelefone", () => {
  it("formata celular com e sem 55", () => {
    expect(formatarTelefone("15991112222")).toBe("(15) 99111-2222");
    expect(formatarTelefone("5515991112222")).toBe("(15) 99111-2222");
  });
  it("devolve cru o que não parece telefone", () => {
    expect(formatarTelefone("12345")).toBe("12345");
    expect(formatarTelefone(null)).toBe("");
  });
});

describe("montarLinhas", () => {
  it("classifica as seis situações", () => {
    const porId = Object.fromEntries(linhas().map((l) => [l.id, l.situacao]));
    expect(porId).toEqual({
      1: "compareceu", 2: "faltou", 3: "desmarcou", 4: "sem_registro",
      5: "aguardando", 6: "agendado", 7: "faltou",
    });
  });
  it("Cancelamento vazio não é desmarcado", () => {
    expect(linhas().find((l) => l.id === 6)!.situacao).toBe("agendado");
  });
  it("detalhe traz motivo do cancelamento e justificativa da falta", () => {
    const l = linhas();
    expect(l.find((x) => x.id === 3)!.detalhe).toBe("viagem");
    expect(l.find((x) => x.id === 2)!.detalhe).toBe("Não justificada");
    expect(l.find((x) => x.id === 7)!.detalhe).toBe("Justificada: atestado");
    expect(l.find((x) => x.id === 1)!.detalhe).toBe("");
  });
  it("unidade vem do canal; canal vazio vira 'Sem unidade'", () => {
    const l = linhas();
    expect(l.find((x) => x.id === 1)!.unidade).toBe("Vila Helena");
    expect(l.find((x) => x.id === 2)!.unidade).toBe("Santa Rosália");
    expect(l.find((x) => x.id === 4)!.unidade).toBe(SEM_UNIDADE);
  });
  it("diz quem registrou a presença", () => {
    const l = linhas();
    expect(l.find((x) => x.id === 1)!.presencaPorLabel).toBe("Paciente (bot)");
    expect(l.find((x) => x.id === 2)!.presencaPorLabel).toBe("Recepção");
    expect(l.find((x) => x.id === 6)!.presencaPorLabel).toBe("");
  });
});

describe("filtrarLinhas", () => {
  it("sem filtro devolve tudo, em ordem de data da consulta", () => {
    expect(ids({})).toEqual([7, 1, 2, 4, 5, 3, 6]);
  });
  it("período pela data da consulta é inclusivo nas duas pontas", () => {
    expect(ids({ de: "2026-12-03", ate: "2026-12-04" })).toEqual([1, 2]);
  });
  it("período pelo dia em que foi marcado", () => {
    expect(ids({ base: "marcacao", de: "2026-12-06", ate: "2026-12-06" })).toEqual([4, 5]);
  });
  it("filtra faltou e desmarcou juntos", () => {
    expect(ids({ situacoes: ["faltou", "desmarcou"] })).toEqual([7, 2, 3]);
  });
  it("filtra por quem agendou: IA, pessoa e os dois baldes sem nome", () => {
    expect(ids({ quem: QUEM_IA })).toEqual([1, 5, 6]);
    expect(ids({ quem: "mathilde" })).toEqual([3]);
    expect(ids({ quem: QUEM_WTS_SEM_NOME })).toEqual([7, 2]);
    expect(ids({ quem: QUEM_PAINEL_SEM_NOME })).toEqual([4]);
  });
  it("filtra por unidade, tipo, origem e campo em branco", () => {
    expect(ids({ unidade: "Santa Rosália" })).toEqual([2, 6]);
    expect(ids({ tipo: "avaliacao" })).toEqual([1, 3]);
    expect(ids({ origem: "Convênio" })).toEqual([3]);
    expect(ids({ tipo: VAZIO })).toEqual([7, 2, 4, 5, 6]);
  });
  it("filtra por quem registrou a presença", () => {
    expect(ids({ presencaPor: "paciente" })).toEqual([1]);
    expect(ids({ presencaPor: "recepcao" })).toEqual([7, 2]);
  });
  it("busca por nome sem acento e por telefone", () => {
    expect(ids({ busca: "debora" })).toEqual([4]);
    expect(ids({ busca: "9333-4444" })).toEqual([2]);
  });
  it("combina filtros em E", () => {
    expect(ids({ quem: QUEM_IA, unidade: "Vila Helena", situacoes: ["compareceu"] })).toEqual([1]);
  });
});

describe("opcoesDeFiltro", () => {
  it("lista quem agendou com a IA primeiro e os sem nome por último", () => {
    expect(opcoesDeFiltro(linhas()).quem).toEqual([
      QUEM_IA, "Mathilde", QUEM_WTS_SEM_NOME, QUEM_PAINEL_SEM_NOME,
    ]);
  });
  it("põe 'Sem unidade' no fim e avisa quando há campo em branco", () => {
    const o = opcoesDeFiltro(linhas());
    expect(o.unidades).toEqual(["Santa Rosália", "Vila Helena", SEM_UNIDADE]);
    expect(o.tipos).toEqual(["Avaliação"]);
    expect(o.temTipoVazio).toBe(true);
    expect(o.profissionais).toEqual([]);
  });
});

describe("resumir", () => {
  it("conta por situação e por quem agendou", () => {
    const r = resumir(linhas());
    expect(r.total).toBe(7);
    expect(Object.fromEntries(r.porSituacao.map((s) => [s.key, s.total]))).toEqual({
      compareceu: 1, faltou: 2, desmarcou: 1, aguardando: 1, sem_registro: 1, agendado: 1,
    });
    expect(r.porQuem[0]).toEqual({ nome: QUEM_IA, tipo: "ia", total: 3 });
    expect(r.taxaComparecimento).toBeCloseTo(33.33, 1);
  });
  it("taxa é null quando nada foi resolvido", () => {
    expect(resumir(filtrarLinhas(linhas(), filtros({ situacoes: ["agendado"] }))).taxaComparecimento).toBeNull();
  });
});

describe("descreverFiltros / colunasExport / nomeArquivo", () => {
  it("descreve só o que foi filtrado", () => {
    expect(descreverFiltros(filtros({ de: "2026-12-01", ate: "2026-12-08", situacoes: ["faltou"], quem: QUEM_IA })))
      .toEqual([
        { rotulo: "Período (data da consulta)", valor: "01/12/2026 a 08/12/2026" },
        { rotulo: "Situação", valor: "Faltou" },
        { rotulo: "Quem agendou", valor: "IA" },
      ]);
    expect(descreverFiltros(filtros())[0].valor).toBe("todo o histórico");
  });
  it("coluna Unidade e Profissional são opcionais", () => {
    const titulos = (o: { comUnidade: boolean; comProfissional: boolean }) => colunasExport(o).map((c) => c.titulo);
    expect(titulos({ comUnidade: true, comProfissional: false })).toContain("Unidade");
    expect(titulos({ comUnidade: false, comProfissional: false })).not.toContain("Unidade");
    expect(titulos({ comUnidade: false, comProfissional: false })).not.toContain("Profissional");
    expect(titulos({ comUnidade: false, comProfissional: false })).toContain("Quem agendou");
  });
  it("monta o nome do arquivo", () => {
    expect(nomeArquivo("odontocompany", { de: "2026-12-01", ate: "2026-12-08" }))
      .toBe("agenda_odontocompany_2026-12-01_a_2026-12-08");
    expect(nomeArquivo("odontocompany", { de: "", ate: "" })).toBe("agenda_odontocompany_tudo");
  });
});
