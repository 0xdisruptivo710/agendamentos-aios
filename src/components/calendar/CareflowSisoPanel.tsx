// Painel lateral das unidades com config.careflow: o que está marcado no SISO
// (inclusive o que a recepção marcou lá, que o painel não vê) e as pendências
// que só a recepção resolve, porque a API do SISO não cancela nem remarca.
import { useMemo } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, CheckCircle2, CircleAlert, Clock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useUnit } from "@/context/UnitContext";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import type { Agendamento } from "@/hooks/useAgendamentos";
import { cruzaSisoComPainel, type SisoAgendamento } from "@/lib/careflow";

const DIAS = 14;
const MAX = 15;

interface Pendencia {
  id: number;
  motivo: string | null;
  id_consulta: number | null;
  id_paciente: number | null;
  inicio: string | null;
  nome: string | null;
}

const quando = (iso: string | null) => {
  if (!iso) return "horário desconhecido";
  const d = new Date(iso.slice(0, 19));
  return Number.isNaN(d.getTime()) ? iso : format(d, "EEE dd/MM 'às' HH:mm", { locale: ptBR });
};

export function CareflowSisoPanel({ agendamentos }: { agendamentos: Agendamento[] }) {
  const unit = useUnit();
  const unidade = unit.config?.careflowUnidade;
  const qc = useQueryClient();

  const siso = useQuery({
    queryKey: ["careflow-siso", unidade],
    enabled: !!unidade,
    refetchInterval: 5 * 60 * 1000,
    queryFn: async () => {
      const hoje = new Date();
      const ate = new Date(Date.now() + DIAS * 86400000);
      const ymd = (d: Date) => format(d, "yyyy-MM-dd");
      const [ag, pac, pend] = await Promise.all([
        supabase
          .from("careflow_agendamentos")
          .select("id, id_paciente, inicio, fim, status, utm_source, sumiu_em, visto_em")
          .eq("unidade", unidade)
          .gte("inicio", ymd(hoje))
          .lt("inicio", ymd(ate))
          .order("inicio")
          .range(0, 999),
        supabase.from("careflow_pacientes").select("id_paciente, nome, telefone").eq("unidade", unidade).range(0, 999),
        supabase
          .from("careflow_pendencias")
          .select("id, motivo, id_consulta, id_paciente, inicio, nome")
          .eq("unidade", unidade)
          .is("resolvido_em", null)
          .order("criado_em"),
      ]);
      if (ag.error) throw ag.error;
      if (pac.error) throw pac.error;
      if (pend.error) throw pend.error;
      const vistos = (ag.data ?? []).map((r) => r.visto_em as string).filter(Boolean).sort();
      return {
        agenda: (ag.data ?? []) as SisoAgendamento[],
        pacientes: (pac.data ?? []) as { id_paciente: number; nome: string | null; telefone: string | null }[],
        pendencias: (pend.data ?? []) as Pendencia[],
        ultimaLeitura: vistos.length ? vistos[vistos.length - 1] : null,
      };
    },
  });

  const resolver = useMutation({
    mutationFn: async (id: number) => {
      const { error } = await supabase
        .from("careflow_pendencias")
        .update({ resolvido_em: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["careflow-siso", unidade] }),
    onError: (e: Error) => toast.error("Erro ao marcar: " + e.message),
  });

  const linhas = useMemo(
    () => (siso.data ? cruzaSisoComPainel(siso.data.agenda, agendamentos, siso.data.pacientes) : []),
    [siso.data, agendamentos],
  );
  const soNoSiso = linhas.filter((l) => !l.noPainel).length;
  const pendencias = siso.data?.pendencias ?? [];

  return (
    <aside className="glass-card rounded-xl p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
            Próximos {DIAS} dias · unidade {unidade}
          </p>
          <h3 className="mt-1 flex items-center gap-2 text-base font-medium text-foreground">
            <Building2 className="h-4 w-4 text-primary" /> Agenda no SISO
          </h3>
        </div>
        {linhas.length > 0 && (
          <span className="shrink-0 rounded-full bg-primary/15 px-2.5 py-1 text-xs font-bold text-primary">
            {linhas.length}
          </span>
        )}
      </div>

      {pendencias.length > 0 && (
        <div className="mb-4 space-y-2 rounded-xl border border-red-500/30 bg-red-500/5 p-3">
          <p className="flex items-center gap-1.5 text-xs font-bold text-red-500">
            <CircleAlert className="h-3.5 w-3.5" /> Cancelar no SISO ({pendencias.length})
          </p>
          <p className="text-[11px] text-muted-foreground">
            Saiu do painel ou do campo de agendamento, mas continua no SISO. A recepção precisa cancelar lá.
          </p>
          {pendencias.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-2 rounded-lg bg-background/60 px-2.5 py-2">
              <div className="min-w-0 text-[12px]">
                <p className="truncate font-semibold text-foreground">{p.nome || `Paciente ${p.id_paciente}`}</p>
                <p className="capitalize text-muted-foreground">
                  {quando(p.inicio)}
                  {p.id_consulta ? ` · consulta ${p.id_consulta}` : ""}
                  {p.motivo?.startsWith("remarcado") ? " · remarcado" : " · excluído"}
                  {p.motivo?.endsWith("_no_campo") ? " pelo campo" : ""}
                </p>
              </div>
              <Button size="sm" variant="outline" className="h-7 shrink-0 text-[11px]" onClick={() => resolver.mutate(p.id)}>
                Cancelei
              </Button>
            </div>
          ))}
        </div>
      )}

      {siso.isLoading ? (
        <p className="text-sm text-muted-foreground">Lendo o SISO…</p>
      ) : siso.isError ? (
        <p className="text-sm text-red-500">Não consegui ler a agenda do SISO.</p>
      ) : linhas.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nada marcado no SISO nos próximos {DIAS} dias.</p>
      ) : (
        <div className="space-y-2">
          {soNoSiso > 0 && (
            <p className="text-[11px] font-semibold text-amber-600">
              {soNoSiso} {soNoSiso === 1 ? "horário está" : "horários estão"} só no SISO (marcados pela recepção lá).
            </p>
          )}
          {linhas.slice(0, MAX).map((l) => (
            <div
              key={l.id}
              className={`rounded-lg border px-3 py-2 text-[12px] ${
                l.noPainel ? "border-emerald-500/30 bg-emerald-500/5" : "border-amber-400/30 bg-amber-400/[0.04]"
              }`}
            >
              <p className="flex items-center gap-1.5 font-semibold text-foreground">
                {l.noPainel ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                ) : (
                  <Clock className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                )}
                <span className="truncate">{l.nome || `Paciente ${l.id_paciente}`}</span>
              </p>
              <p className="mt-0.5 capitalize text-muted-foreground">
                {quando(l.inicio)} · {l.noPainel ? "no painel" : l.origemAios ? "AIOS, fora do painel" : "só no SISO"}
              </p>
            </div>
          ))}
          {linhas.length > MAX && (
            <p className="pt-1 text-center text-[11px] font-semibold text-muted-foreground">+ {linhas.length - MAX} mais</p>
          )}
        </div>
      )}
      {siso.data?.ultimaLeitura && (
        <p className="mt-3 text-[10px] text-muted-foreground">
          Última leitura do SISO: {format(new Date(siso.data.ultimaLeitura), "dd/MM HH:mm")}
        </p>
      )}
    </aside>
  );
}
