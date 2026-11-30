// Espelho do painel no Careflow/SISO (unidades com config.careflow).
// O n8n grava o resultado em careflow_status na linha da agenda; aqui ficam a
// leitura desse status (ficha e calendário) e o aviso logo depois de criar.
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export type CareflowTom = "ok" | "erro" | "aviso" | "processando";

export function careflowTom(status: string | null | undefined): CareflowTom {
  const s = status ?? "";
  if (s.startsWith("OK")) return "ok";
  if (s.startsWith("ERRO")) return "erro";
  if (s.startsWith("AVISO")) return "aviso";
  return "processando";
}

export function careflowRotulo(status: string | null | undefined): string {
  const s = status ?? "";
  switch (careflowTom(s)) {
    case "ok":
      return s.includes("já estava") ? "SISO: já estava agendado ✓" : "SISO: agendado ✓";
    case "erro":
      return `SISO: NÃO agendado. ${s.replace(/^ERRO:?\s*/, "")}`;
    case "aviso":
      return `SISO: confira. ${s.replace(/^AVISO:?\s*/, "")}`;
    default:
      return "SISO: aguardando espelho…";
  }
}

// Calendário: marca com ⚠️ o que não entrou no SISO.
export function careflowFalhou(status: string | null | undefined): boolean {
  const t = careflowTom(status);
  return t === "erro" || t === "aviso";
}

const TENTATIVAS = 8;
const INTERVALO_MS = 4000;

// O espelho é assíncrono: o painel salva na hora, mas o SISO pode recusar
// (horário fora da agenda, cadastro). Sem este aviso a recepção acharia que
// o agendamento entrou lá.
export function monitorEspelhoCareflow(table: string, telefone: string, datas: string[]) {
  let tentativa = 0;
  const checa = async () => {
    tentativa++;
    const { data } = await supabase
      .from(table)
      .select("Data, careflow_status")
      .eq("Número", telefone)
      .in("Data", datas);
    const rows = (data ?? []) as { Data: string; careflow_status: string | null }[];
    const processando = rows.length < datas.length || rows.some((r) => !r.careflow_status);
    if (processando && tentativa < TENTATIVAS) {
      setTimeout(checa, INTERVALO_MS);
      return;
    }
    const falhas = rows.filter((r) => careflowFalhou(r.careflow_status));
    if (falhas.length > 0) {
      for (const r of falhas) {
        toast.error(`${r.Data}: ${careflowRotulo(r.careflow_status)}`, {
          duration: 60000,
          description: "O agendamento existe SÓ no painel. Confira a agenda do SISO.",
        });
      }
    } else if (!processando && rows.length > 0) {
      toast.success("Agendamento espelhado no SISO ✓");
    } else {
      toast.info("Espelho no SISO ainda processando. O status aparece no agendamento em instantes.", {
        duration: 15000,
      });
    }
  };
  setTimeout(checa, INTERVALO_MS);
}

// ---- Agenda do SISO x painel ----------------------------------------------

export interface SisoAgendamento {
  id: number;
  id_paciente: number;
  inicio: string; // "yyyy-MM-ddTHH:mm:ss" (hora local da unidade, sem fuso)
  fim: string | null;
  status: string | null;
  utm_source: string | null;
  sumiu_em: string | null;
}

export interface SisoLinha extends SisoAgendamento {
  nome: string | null;      // do de-para careflow_pacientes (só quem já passou pelo espelho)
  telefone: string | null;
  noPainel: boolean;        // existe sessão do painel com esse paciente nesse horário
  origemAios: boolean;      // gravado pelo AIOS (painel ou IA)
}

const chave = (idPaciente: number | null | undefined, inicio: string) => `${idPaciente}|${inicio.slice(0, 16)}`;

const pad2 = (n: number) => String(n).padStart(2, "0");
export function inicioLocal(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function cruzaSisoComPainel(
  siso: SisoAgendamento[],
  painel: { careflow_id_paciente: number | null; parsedDate: Date | null; Cancelamento?: string | null }[],
  pacientes: { id_paciente: number; nome: string | null; telefone: string | null }[],
): SisoLinha[] {
  const noPainel = new Set(
    painel
      .filter((p) => p.careflow_id_paciente && p.parsedDate && !p.Cancelamento)
      .map((p) => chave(p.careflow_id_paciente, inicioLocal(p.parsedDate as Date))),
  );
  const pac = new Map(pacientes.map((p) => [p.id_paciente, p] as const));
  return siso
    .filter((s) => !s.sumiu_em)
    .map((s) => ({
      ...s,
      nome: pac.get(s.id_paciente)?.nome ?? null,
      telefone: pac.get(s.id_paciente)?.telefone ?? null,
      noPainel: noPainel.has(chave(s.id_paciente, s.inicio)),
      origemAios: (s.utm_source ?? "").startsWith("aios"),
    }))
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
}
