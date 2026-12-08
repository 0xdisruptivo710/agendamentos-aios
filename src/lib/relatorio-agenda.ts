// Relatório da agenda em LISTA (aba "Lista e exportação", config.relatorioAgenda).
// Pedido da OdontoCompany em 08/12/2026: filtrar a agenda por situação (faltou,
// desmarcou...), saber QUEM marcou cada consulta (IA, Mathilde ou outro
// colaborador) e tirar isso em Excel e PDF.
//
// Tudo aqui é função pura para ter teste: é a lista que a clínica vai imprimir
// e conferir contra o sistema dela.
import { format, isValid } from "date-fns";
import { dayKeyFromDate } from "@/lib/agendamento-date";
import { deriveStatus } from "@/lib/agendamento-status";
import { chaveNome } from "@/lib/relatorio-normaliza";

// --- Situação ---------------------------------------------------------------

export type Situacao =
  | "compareceu"
  | "faltou"
  | "desmarcou"
  | "aguardando"
  | "sem_registro"
  | "agendado";

export const SITUACOES: { key: Situacao; label: string; ajuda: string }[] = [
  { key: "compareceu", label: "Compareceu", ajuda: "presença registrada pelo paciente (bot) ou pela recepção" },
  { key: "faltou", label: "Faltou", ajuda: "falta registrada, justificada ou não" },
  { key: "desmarcou", label: "Desmarcou", ajuda: "consulta cancelada, com o motivo quando foi informado" },
  { key: "aguardando", label: "Aguardando resposta", ajuda: "o bot perguntou e o paciente ainda não respondeu" },
  { key: "sem_registro", label: "Sem presença lançada", ajuda: "a consulta passou e ninguém registrou" },
  { key: "agendado", label: "Agendado", ajuda: "a consulta ainda vai acontecer" },
];

const LABEL_SITUACAO = Object.fromEntries(SITUACOES.map((s) => [s.key, s.label])) as Record<Situacao, string>;

// --- Quem agendou -----------------------------------------------------------

// A linha nasce por três portas, e só uma delas sabe o nome de quem marcou:
//   - IA: grava "IA V3" na coluna Agendou;
//   - colaborador pelo WhatsApp (campo "agendamento" do WTS): o n8n grava
//     Confirmação = OK. O nome vai em "Responsável Agendamento" só a partir de
//     quando o fluxo passou a gravá-lo; antes disso não existe em lugar nenhum;
//   - recepção pelo painel: Confirmação vazia. O painel não tem login, então o
//     nome só existe quando a pessoa escolhe "Quem está agendando" ao criar.
// Os dois baldes "sem nome" ficam separados e com o nome honesto: juntar tudo
// em "Equipe" esconderia justamente o que dá para corrigir.
export type QuemTipo = "ia" | "pessoa" | "wts" | "painel";

export const QUEM_IA = "IA";
export const QUEM_WTS_SEM_NOME = "Equipe pelo WhatsApp (sem nome)";
export const QUEM_PAINEL_SEM_NOME = "Recepção pelo painel (sem nome)";

export interface QuemAgendouInput {
  Responsavel_Agendamento?: string | null;
  Agendou?: string | null;
  "Confirmação"?: string | null;
}

const EH_IA = /^ia(\b|$)/i;

export function quemAgendou(a: QuemAgendouInput): { nome: string; tipo: QuemTipo } {
  const resp = (a.Responsavel_Agendamento ?? "").replace(/\s+/g, " ").trim();
  if (resp) return EH_IA.test(resp) ? { nome: QUEM_IA, tipo: "ia" } : { nome: resp, tipo: "pessoa" };
  if (EH_IA.test((a.Agendou ?? "").trim())) return { nome: QUEM_IA, tipo: "ia" };
  const conf = (a["Confirmação"] ?? "").trim().toLowerCase();
  if (conf.includes("ok") || conf.includes("confirm")) return { nome: QUEM_WTS_SEM_NOME, tipo: "wts" };
  return { nome: QUEM_PAINEL_SEM_NOME, tipo: "painel" };
}

// --- Linha do relatório -----------------------------------------------------

export interface AgendamentoRelatorio extends QuemAgendouInput {
  id: number;
  created_at?: string | null;
  parsedDate?: Date | null;
  Nome?: string | null;
  "Número"?: string | null;
  Tipo?: string | null;
  Procedimento?: string | null;
  Origem?: string | null;
  Presenca?: string | null;
  Justificativa?: string | null;
  Cancelamento?: string | null;
  Comparecimento_Perguntado_Em?: string | null;
  Comparecimento_Resposta?: string | null;
  Responsavel_Atendimento?: string | null;
  "Anotações"?: string | null;
  Canal?: string | null;
}

export type PresencaPor = "" | "paciente" | "recepcao";

export interface LinhaRelatorio {
  id: number;
  data: Date | null;
  diaConsulta: string | null;  // "yyyy-MM-dd"
  dataTxt: string;             // "08/12/2026"
  hora: string;                // "14:30"
  paciente: string;
  telefone: string;
  unidade: string;
  tipo: string;
  procedimento: string;
  origem: string;
  situacao: Situacao;
  situacaoLabel: string;
  detalhe: string;             // motivo do cancelamento / justificativa da falta
  presencaPor: PresencaPor;
  presencaPorLabel: string;
  quem: string;
  quemTipo: QuemTipo;
  marcadoEm: Date | null;
  diaMarcado: string | null;   // "yyyy-MM-dd"
  marcadoEmTxt: string;        // "07/12/2026 16:38"
  profissional: string;
  anotacoes: string;
}

export const SEM_UNIDADE = "Sem unidade";

function limpo(s: string | null | undefined): string {
  return (s ?? "").replace(/\s+/g, " ").trim();
}

// "5515991511317" / "15991511317" -> "(15) 99151-1317". O que não tiver cara de
// telefone brasileiro sai como veio: melhor um número cru do que um inventado.
export function formatarTelefone(raw: string | null | undefined): string {
  const d = (raw ?? "").replace(/\D/g, "");
  const local = d.length > 11 && d.startsWith("55") ? d.slice(2) : d;
  if (local.length === 11) return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  if (local.length === 10) return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  return limpo(raw);
}

function situacaoDe(a: AgendamentoRelatorio, now: Date): Situacao {
  // Mesma cadeia da agenda (presença > cancelamento > perguntado > futuro >
  // passou sem registro), para a lista nunca discordar do chip do calendário.
  const key = deriveStatus(a, { comparecimento: true, now }).key;
  if (key === "compareceu") return "compareceu";
  if (key === "faltou" || key === "faltou_justificada") return "faltou";
  if (key === "cancelado") return "desmarcou";
  if (key === "aguardando") return "aguardando";
  if (key === "a_marcar") return "sem_registro";
  return "agendado";
}

function detalheDe(a: AgendamentoRelatorio, situacao: Situacao): string {
  if (situacao === "desmarcou") return limpo(a.Cancelamento);
  if (situacao === "faltou") {
    const p = (a.Presenca ?? "").toLowerCase();
    const justificada = p.includes("justificad") && !/n[aã]o\s+justificad/.test(p);
    const texto = limpo(a.Justificativa);
    if (justificada) return texto ? `Justificada: ${texto}` : "Justificada";
    return texto ? `Não justificada: ${texto}` : "Não justificada";
  }
  return "";
}

export interface OpcoesLinhas {
  // Número WhatsApp da unidade -> nome (config.canais). Sem mapa, a coluna
  // Unidade mostra o próprio canal.
  canais?: Record<string, string>;
  now?: Date;
}

export function montarLinhas(agendamentos: AgendamentoRelatorio[], opts: OpcoesLinhas = {}): LinhaRelatorio[] {
  const now = opts.now ?? new Date();
  const canais = opts.canais ?? {};
  return agendamentos.map((a) => {
    const data = a.parsedDate ?? null;
    const situacao = situacaoDe(a, now);
    const quem = quemAgendou(a);
    const criado = a.created_at ? new Date(a.created_at) : null;
    const marcadoEm = criado && isValid(criado) ? criado : null;
    const canal = limpo(a.Canal);
    const temPresenca = !!limpo(a.Presenca);
    const presencaPor: PresencaPor = !temPresenca
      ? ""
      : limpo(a.Comparecimento_Resposta) ? "paciente" : "recepcao";
    return {
      id: a.id,
      data,
      diaConsulta: data ? dayKeyFromDate(data) : null,
      dataTxt: data ? format(data, "dd/MM/yyyy") : "",
      hora: data ? format(data, "HH:mm") : "",
      paciente: limpo(a.Nome),
      telefone: formatarTelefone(a["Número"]),
      unidade: canal ? canais[canal] ?? canal : SEM_UNIDADE,
      tipo: limpo(a.Tipo),
      procedimento: limpo(a.Procedimento),
      origem: limpo(a.Origem),
      situacao,
      situacaoLabel: LABEL_SITUACAO[situacao],
      detalhe: detalheDe(a, situacao),
      presencaPor,
      presencaPorLabel: presencaPor === "paciente" ? "Paciente (bot)" : presencaPor === "recepcao" ? "Recepção" : "",
      quem: quem.nome,
      quemTipo: quem.tipo,
      marcadoEm,
      diaMarcado: marcadoEm ? dayKeyFromDate(marcadoEm) : null,
      marcadoEmTxt: marcadoEm ? format(marcadoEm, "dd/MM/yyyy HH:mm") : "",
      profissional: limpo(a.Responsavel_Atendimento),
      anotacoes: limpo(a["Anotações"]),
    };
  });
}

// --- Filtros ----------------------------------------------------------------

// Valor de filtro para "campo em branco" (ex.: consultas sem Tipo preenchido).
export const VAZIO = "__vazio__";

export interface FiltrosRelatorio {
  de: string;   // "yyyy-MM-dd" inclusive; "" = sem limite
  ate: string;  // "yyyy-MM-dd" inclusive; "" = sem limite
  // O período vale sobre a data da CONSULTA ou sobre o dia em que ela foi
  // MARCADA (created_at). O segundo é o que responde "quantas a IA marcou
  // esta semana".
  base: "consulta" | "marcacao";
  situacoes: Situacao[];   // [] = todas
  quem: string;            // "" = todos; senão o nome exato de quemAgendou
  unidade: string;
  tipo: string;            // "" | VAZIO | valor
  origem: string;          // "" | VAZIO | valor
  profissional: string;    // "" | VAZIO | valor
  presencaPor: PresencaPor;
  busca: string;           // nome (sem acento/caixa) ou telefone (4+ dígitos)
}

export const FILTROS_VAZIOS: Omit<FiltrosRelatorio, "de" | "ate"> = {
  base: "consulta",
  situacoes: [],
  quem: "",
  unidade: "",
  tipo: "",
  origem: "",
  profissional: "",
  presencaPor: "",
  busca: "",
};

function casa(valor: string, filtro: string): boolean {
  if (!filtro) return true;
  if (filtro === VAZIO) return !valor;
  return chaveNome(valor) === chaveNome(filtro);
}

export function filtrarLinhas(linhas: LinhaRelatorio[], f: FiltrosRelatorio): LinhaRelatorio[] {
  const situacoes = new Set(f.situacoes);
  const q = f.busca.trim();
  const qNome = chaveNome(q);
  const qDigitos = q.replace(/\D/g, "");
  const saida = linhas.filter((l) => {
    const dia = f.base === "marcacao" ? l.diaMarcado : l.diaConsulta;
    // Com período definido, linha sem data fica fora: não dá para dizer que ela
    // pertence ao intervalo.
    if (f.de || f.ate) {
      if (!dia) return false;
      if (f.de && dia < f.de) return false;
      if (f.ate && dia > f.ate) return false;
    }
    if (situacoes.size && !situacoes.has(l.situacao)) return false;
    if (f.quem && chaveNome(l.quem) !== chaveNome(f.quem)) return false;
    if (f.unidade && l.unidade !== f.unidade) return false;
    if (!casa(l.tipo, f.tipo)) return false;
    if (!casa(l.origem, f.origem)) return false;
    if (!casa(l.profissional, f.profissional)) return false;
    if (f.presencaPor && l.presencaPor !== f.presencaPor) return false;
    if (q) {
      const porNome = !!qNome && chaveNome(l.paciente).includes(qNome);
      const porFone = qDigitos.length >= 4 && l.telefone.replace(/\D/g, "").includes(qDigitos);
      if (!porNome && !porFone) return false;
    }
    return true;
  });
  // Ordem da própria agenda: por data da consulta; sem data vai para o fim.
  return saida.sort(
    (a, b) => (a.data?.getTime() ?? Number.POSITIVE_INFINITY) - (b.data?.getTime() ?? Number.POSITIVE_INFINITY),
  );
}

// --- Opções dos filtros -----------------------------------------------------

export interface OpcoesFiltro {
  quem: string[];
  unidades: string[];
  tipos: string[];
  origens: string[];
  profissionais: string[];
  temTipoVazio: boolean;
  temOrigemVazia: boolean;
  temProfissionalVazio: boolean;
}

// Uma entrada por valor normalizado, na grafia mais usada.
function distintos(valores: string[]): string[] {
  const grupos = new Map<string, Map<string, number>>();
  for (const v of valores) {
    if (!v) continue;
    const k = chaveNome(v);
    const g = grupos.get(k) ?? new Map<string, number>();
    g.set(v, (g.get(v) ?? 0) + 1);
    grupos.set(k, g);
  }
  return Array.from(grupos.values())
    .map((g) => Array.from(g.entries()).sort((a, b) => b[1] - a[1])[0][0])
    .sort((a, b) => a.localeCompare(b, "pt-BR"));
}

const ORDEM_QUEM: Record<QuemTipo, number> = { ia: 0, pessoa: 1, wts: 2, painel: 3 };

// Saem da lista INTEIRA, não do período: a opção não some do dropdown quando a
// pessoa troca a data.
export function opcoesDeFiltro(linhas: LinhaRelatorio[]): OpcoesFiltro {
  const tipoDoNome = new Map<string, QuemTipo>();
  for (const l of linhas) if (!tipoDoNome.has(l.quem)) tipoDoNome.set(l.quem, l.quemTipo);
  const quem = distintos(linhas.map((l) => l.quem)).sort(
    (a, b) =>
      ORDEM_QUEM[tipoDoNome.get(a) ?? "pessoa"] - ORDEM_QUEM[tipoDoNome.get(b) ?? "pessoa"] ||
      a.localeCompare(b, "pt-BR"),
  );
  const unidades = Array.from(new Set(linhas.map((l) => l.unidade))).sort(
    (a, b) => Number(a === SEM_UNIDADE) - Number(b === SEM_UNIDADE) || a.localeCompare(b, "pt-BR"),
  );
  return {
    quem,
    unidades,
    tipos: distintos(linhas.map((l) => l.tipo)),
    origens: distintos(linhas.map((l) => l.origem)),
    profissionais: distintos(linhas.map((l) => l.profissional)),
    temTipoVazio: linhas.some((l) => !l.tipo),
    temOrigemVazia: linhas.some((l) => !l.origem),
    temProfissionalVazio: linhas.some((l) => !l.profissional),
  };
}

// --- Resumo -----------------------------------------------------------------

export interface ResumoRelatorio {
  total: number;
  porSituacao: { key: Situacao; label: string; total: number }[];
  porQuem: { nome: string; tipo: QuemTipo; total: number }[];
  // % de comparecimento entre as resolvidas (compareceu + faltou). null = nada
  // resolvido: mostrar 0% faria parecer que ninguém veio.
  taxaComparecimento: number | null;
}

export function resumir(linhas: LinhaRelatorio[]): ResumoRelatorio {
  const sit = new Map<Situacao, number>();
  const quem = new Map<string, { nome: string; tipo: QuemTipo; total: number }>();
  for (const l of linhas) {
    sit.set(l.situacao, (sit.get(l.situacao) ?? 0) + 1);
    const k = chaveNome(l.quem);
    const atual = quem.get(k);
    if (atual) atual.total++;
    else quem.set(k, { nome: l.quem, tipo: l.quemTipo, total: 1 });
  }
  const compareceu = sit.get("compareceu") ?? 0;
  const faltou = sit.get("faltou") ?? 0;
  return {
    total: linhas.length,
    porSituacao: SITUACOES.map((s) => ({ key: s.key, label: s.label, total: sit.get(s.key) ?? 0 })),
    porQuem: Array.from(quem.values()).sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, "pt-BR")),
    taxaComparecimento: compareceu + faltou > 0 ? (compareceu / (compareceu + faltou)) * 100 : null,
  };
}

// --- Texto dos filtros aplicados (cabeçalho do PDF e aba Resumo do Excel) ---

function brData(iso: string): string {
  const [y, m, d] = iso.split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

const rotuloVazio = (v: string) => (v === VAZIO ? "(não informado)" : v);

export function descreverFiltros(f: FiltrosRelatorio): { rotulo: string; valor: string }[] {
  const periodo =
    f.de && f.ate ? `${brData(f.de)} a ${brData(f.ate)}`
      : f.de ? `a partir de ${brData(f.de)}`
        : f.ate ? `até ${brData(f.ate)}`
          : "todo o histórico";
  const out = [{
    rotulo: f.base === "marcacao" ? "Período (dia em que foi marcado)" : "Período (data da consulta)",
    valor: periodo,
  }];
  if (f.situacoes.length) {
    out.push({ rotulo: "Situação", valor: f.situacoes.map((s) => LABEL_SITUACAO[s]).join(", ") });
  }
  if (f.quem) out.push({ rotulo: "Quem agendou", valor: f.quem });
  if (f.unidade) out.push({ rotulo: "Unidade", valor: f.unidade });
  if (f.tipo) out.push({ rotulo: "Tipo", valor: rotuloVazio(f.tipo) });
  if (f.origem) out.push({ rotulo: "Origem", valor: rotuloVazio(f.origem) });
  if (f.profissional) out.push({ rotulo: "Profissional", valor: rotuloVazio(f.profissional) });
  if (f.presencaPor) {
    out.push({ rotulo: "Presença registrada por", valor: f.presencaPor === "paciente" ? "Paciente (bot)" : "Recepção" });
  }
  if (f.busca.trim()) out.push({ rotulo: "Busca", valor: f.busca.trim() });
  return out;
}

// --- Colunas da exportação --------------------------------------------------

export interface ColunaExport {
  titulo: string;
  largura: number; // em caracteres (Excel); o PDF usa como peso relativo
  // Fica fora do PDF: a folha deitada não comporta as 15 colunas legíveis.
  soExcel?: boolean;
  valor: (l: LinhaRelatorio) => string;
}

// `comUnidade`: só a visão geral (as duas clínicas juntas) precisa da coluna;
// nas agendas por unidade ela repetiria o mesmo nome em toda linha.
export function colunasExport(opts: { comUnidade: boolean; comProfissional: boolean }): ColunaExport[] {
  const cols: (ColunaExport | false)[] = [
    { titulo: "Data", largura: 12, valor: (l) => l.dataTxt },
    { titulo: "Hora", largura: 7, valor: (l) => l.hora },
    { titulo: "Paciente", largura: 30, valor: (l) => l.paciente },
    { titulo: "Telefone", largura: 17, valor: (l) => l.telefone },
    opts.comUnidade && { titulo: "Unidade", largura: 15, valor: (l) => l.unidade },
    { titulo: "Situação", largura: 20, valor: (l) => l.situacaoLabel },
    { titulo: "Motivo / justificativa", largura: 32, valor: (l) => l.detalhe },
    { titulo: "Quem agendou", largura: 26, valor: (l) => l.quem },
    { titulo: "Marcado em", largura: 17, valor: (l) => l.marcadoEmTxt },
    { titulo: "Tipo", largura: 18, valor: (l) => l.tipo },
    { titulo: "Procedimento", largura: 24, valor: (l) => l.procedimento },
    { titulo: "Origem", largura: 12, valor: (l) => l.origem },
    opts.comProfissional && { titulo: "Profissional", largura: 20, valor: (l) => l.profissional },
    { titulo: "Presença registrada por", largura: 18, valor: (l) => l.presencaPorLabel, soExcel: true },
    { titulo: "Anotações", largura: 30, valor: (l) => l.anotacoes, soExcel: true },
  ];
  return cols.filter((c): c is ColunaExport => !!c);
}

// Nome de arquivo sem acento nem espaço: "agenda_odontocompany-vila-helena_2026-12-01_a_2026-12-08".
export function nomeArquivo(slug: string, f: Pick<FiltrosRelatorio, "de" | "ate">): string {
  const periodo = f.de && f.ate ? `${f.de}_a_${f.ate}` : f.de ? `desde_${f.de}` : f.ate ? `ate_${f.ate}` : "tudo";
  return `agenda_${slug}_${periodo}`;
}
