import { useMemo, useState } from "react";
import { addDays, addMonths, addWeeks, isToday, subDays, subMonths, subWeeks } from "date-fns";
import { motion } from "framer-motion";
import { AlertCircle, BarChart3, CalendarDays, CheckCircle, ClipboardCheck, ListFilter, Loader2, Search, UserCheck, Users, X } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CalendarHeader } from "@/components/calendar/CalendarHeader";
import { CategoriasDialog } from "@/components/calendar/CategoriasDialog";
import { ProcedimentosDialog } from "@/components/calendar/ProcedimentosDialog";
import { FeriadosDialog } from "@/components/calendar/FeriadosDialog";
import { CreateAppointmentDialog } from "@/components/calendar/CreateAppointmentDialog";
import { DayView } from "@/components/calendar/DayView";
import { EventDetailDialog, type EventSuggestions } from "@/components/calendar/EventDetailDialog";
import { MonthView } from "@/components/calendar/MonthView";
import { ReportsView } from "@/components/calendar/ReportsView";
import { AgendaListReport } from "@/components/calendar/AgendaListReport";
import { PresencasPendentesPanel } from "@/components/calendar/PresencasPendentesPanel";
import { pendentesDePresenca, DIAS_PENDENTES } from "@/components/calendar/PresencaRapida";
import { UpcomingAppointmentsPanel } from "@/components/calendar/UpcomingAppointmentsPanel";
import { CareflowSisoPanel } from "@/components/calendar/CareflowSisoPanel";
import { WeekView } from "@/components/calendar/WeekView";
import { useAgendamentos, type Agendamento } from "@/hooks/useAgendamentos";
import { useAtendentes, useCoresProfissionais } from "@/hooks/useAtendentes";
import { useProcedimentos } from "@/hooks/useProcedimentos";
import { useUnit } from "@/context/UnitContext";
import { janelaDoPainel } from "@/lib/agenda-janela";
import { LEGENDA_COMPARECIMENTO, TONE_CHIP, deriveStatus } from "@/lib/agendamento-status";
import { legendaCores, matchProfissional, normalizarTexto } from "@/lib/profissional-cores";
import { cn } from "@/lib/utils";
import { chaveNome } from "@/lib/relatorio-normaliza";

function distinct(values: (string | null)[]): string[] {
  return Array.from(new Set(values.filter((v): v is string => !!v && v.trim() !== "")))
    .sort((a, b) => a.localeCompare(b, "pt-BR"));
}

const UnitPanel = () => {
  const cfg = useUnit().config;
  const [currentDate, setCurrentDate] = useState(new Date());
  const [view, setView] = useState<"month" | "week" | "day">("month");
  const [selectedEvent, setSelectedEvent] = useState<Agendamento | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [categoriasOpen, setCategoriasOpen] = useState(false);
  const [feriadosOpen, setFeriadosOpen] = useState(false);
  const [procedimentosOpen, setProcedimentosOpen] = useState(false);
  const [busca, setBusca] = useState("");
  // Filtro por profissional (config.filtroProfissional): "" = todos. Recebe o
  // nome completo (dropdown) ou só o primeiro nome (clique na legenda de cores).
  const [fisio, setFisio] = useState("");
  const [activeTab, setActiveTab] = useState("agenda");
  // Leitura normal: só a janela de datas que a tela desenha (config.janelaData).
  // Nas unidades sem a flag, `janela` é ignorada e o hook baixa a tabela toda.
  const janela = useMemo(() => janelaDoPainel(currentDate), [currentDate]);
  const { data: agendamentosJanela, isLoading, isError, error } = useAgendamentos(janela);

  // A busca de paciente e os Relatórios falam do histórico INTEIRO, não do mês na
  // tela: uma busca por nome que só olhasse a janela esconderia o paciente antigo
  // e pareceria cadastro perdido. Esta segunda leitura só dispara quando uma das
  // duas é usada, e depois fica em cache. Enquanto ela não chega, a tela segue
  // mostrando a janela (`isFetchingTudo` avisa que ainda falta histórico).
  const precisaHistorico = !!cfg?.janelaData && (busca.trim().length > 0 || activeTab === "reports" || activeTab === "lista");
  const { data: agendamentosTudo, isFetching: isFetchingTudo } = useAgendamentos(undefined, precisaHistorico);
  const agendamentos = precisaHistorico && agendamentosTudo ? agendamentosTudo : agendamentosJanela;

  const { data: atendentes } = useAtendentes();
  const { data: procedimentosCadastrados } = useProcedimentos();

  // Busca de paciente (config.busca): nome (sem acento/caixa) ou telefone
  // (termo com 4+ dígitos). Filtro por profissional (config.filtroProfissional):
  // prefixo do Resp. atendimento. Os dois compõem em E lógico; vazios = tudo.
  const agendamentosVisiveis = useMemo(() => {
    const all = agendamentos ?? [];
    const q = busca.trim();
    const buscaAtiva = !!cfg?.busca && !!q;
    const fisioAtivo = !!cfg?.filtroProfissional && !!fisio;
    if (!buscaAtiva && !fisioAtivo) return all;
    const qn = normalizarTexto(q);
    const qDigits = q.replace(/\D/g, "");
    return all.filter((a) => {
      if (fisioAtivo && !matchProfissional(a.Responsavel_Atendimento, fisio)) return false;
      if (!buscaAtiva) return true;
      if (a.Nome && normalizarTexto(a.Nome).includes(qn)) return true;
      if (qDigits.length >= 4) {
        const tel = (a["Número"] ?? "").replace(/\D/g, "");
        if (tel.includes(qDigits)) return true;
      }
      return false;
    });
  }, [agendamentos, busca, fisio, cfg?.busca, cfg?.filtroProfissional]);

  // Legenda de cores por profissional: config.cores + cores definidas na UI
  // (cadastro de atendentes) — mesmas cores que as views usam nos cards.
  const coresProfissionais = useCoresProfissionais();
  const legenda = useMemo(() => legendaCores(coresProfissionais), [coresProfissionais]);

  const handlePrev = () => {
    if (view === "month") setCurrentDate((d) => subMonths(d, 1));
    else if (view === "week") setCurrentDate((d) => subWeeks(d, 1));
    else setCurrentDate((d) => subDays(d, 1));
  };

  const handleNext = () => {
    if (view === "month") setCurrentDate((d) => addMonths(d, 1));
    else if (view === "week") setCurrentDate((d) => addWeeks(d, 1));
    else setCurrentDate((d) => addDays(d, 1));
  };

  const handleEventClick = (event: Agendamento) => {
    setSelectedEvent(event);
    if (event.parsedDate) setCurrentDate(event.parsedDate);
    setDialogOpen(true);
  };

  // Atendentes cadastrados (tabela painel_atendentes) entram como opção no
  // dropdown de responsável, mesmo antes de terem qualquer agendamento.
  const atendenteNomes = useMemo(() => (atendentes ?? []).map((a) => a.nome), [atendentes]);

  // Procedimentos cadastrados (tabela painel_procedimentos) somam às sugestões
  // do campo "Procedimento", junto com os valores já usados na agenda.
  const procedimentoNomes = useMemo(
    () => (procedimentosCadastrados ?? []).map((p) => p.nome),
    [procedimentosCadastrados],
  );

  const suggestions: EventSuggestions = useMemo(() => ({
    respAgendamento: distinct([...(agendamentos ?? []).map((a) => a.Responsavel_Agendamento), ...atendenteNomes]),
    respAtendimento: distinct([...(agendamentos ?? []).map((a) => a.Responsavel_Atendimento), ...atendenteNomes]),
    procedimento: distinct([...(agendamentos ?? []).map((a) => a.Procedimento), ...procedimentoNomes]),
  }), [agendamentos, atendenteNomes, procedimentoNomes]);

  // Opções do dropdown de profissional: a base tem valores com espaço sobrando
  // ("Nice" e "Nice "), que o distinct trata como diferentes — dedupe trimado
  // só aqui para o dropdown não mostrar nome repetido.
  // Com lista fechada (config.profissionaisFechados) o dropdown é o cadastro;
  // senão, uma entrada por nome normalizado (sem acento/caixa/espaço).
  const profissionaisFiltro = useMemo(() => {
    if (cfg?.profissionaisFechados && atendenteNomes.length) return atendenteNomes;
    const porChave = new Map<string, string>();
    for (const n of suggestions.respAtendimento) {
      const t = n.trim();
      if (t && !porChave.has(chaveNome(t))) porChave.set(chaveNome(t), t);
    }
    return Array.from(porChave.values());
  }, [suggestions.respAtendimento, cfg?.profissionaisFechados, atendenteNomes]);

  const stats = useMemo(() => {
    if (!agendamentos) return { total: 0, today: 0, confirmed: 0, pending: 0 };

    const today = agendamentos.filter((a) => (a.parsedDate ? isToday(a.parsedDate) : false));
    const confirmed = agendamentos.filter((a) => {
      const s = a.Confirmação?.toLowerCase() || "";
      return s.includes("confirm") || s.includes("ok");
    });
    const pending = agendamentos.filter((a) => !a.Confirmação);

    return { total: agendamentos.length, today: today.length, confirmed: confirmed.length, pending: pending.length };
  }, [agendamentos]);

  // Cartões do fluxo de comparecimento. Os de "Confirmados / Pendentes" saíam de
  // `Confirmação`, que só diz se a linha nasceu pela automação do WhatsApp — o
  // dono da clínica leu como "o paciente confirmou" e desconfiou do painel
  // inteiro (19/11/2026). Aqui em cima fica o que é fato: quem veio hoje, quem
  // faltou hoje e quantas consultas ainda estão sem registro.
  const statsComparecimento = useMemo(() => {
    const lista = agendamentos ?? [];
    const now = new Date();
    const doDia = lista.filter((a) => (a.parsedDate ? isToday(a.parsedDate) : false));
    const presencaDe = (a: Agendamento) => (a.Presenca ?? "").toLowerCase();
    return {
      hoje: doDia.length,
      compareceuHoje: doDia.filter((a) => presencaDe(a).includes("compareceu")).length,
      faltouHoje: doDia.filter((a) => presencaDe(a).includes("falt")).length,
      // Mesma janela do painel da direita: o cartão é a tarefa da semana, não o
      // passivo histórico da base.
      aMarcar: pendentesDePresenca(lista, now).length,
    };
  }, [agendamentos]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {isError && (
          <div className="mb-4 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            Erro ao carregar agendamentos: {(error as any)?.message || "verifique a conexão / permissões da tabela."}
          </div>
        )}

        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          {(cfg?.comparecimento
            ? [
                { label: "Hoje", value: statsComparecimento.hoje, icon: Users, color: "text-primary", bg: "bg-secondary" },
                { label: "Compareceram hoje", value: statsComparecimento.compareceuHoje, icon: UserCheck, color: "text-emerald-700", bg: "bg-emerald-500/10" },
                { label: "Faltaram hoje", value: statsComparecimento.faltouHoje, icon: AlertCircle, color: "text-destructive", bg: "bg-destructive/10" },
                { label: `A marcar (${DIAS_PENDENTES}d)`, value: statsComparecimento.aMarcar, icon: ClipboardCheck, color: "text-amber-600", bg: "bg-amber-400/10" },
              ]
            : [
            { label: "Total", value: stats.total, icon: CalendarDays, color: "text-primary", bg: "bg-secondary" },
            { label: "Hoje", value: stats.today, icon: Users, color: "text-primary", bg: "bg-secondary" },
            { label: "Confirmados", value: stats.confirmed, icon: CheckCircle, color: "text-primary", bg: "bg-secondary" },
            { label: "Pendentes", value: stats.pending, icon: AlertCircle, color: "text-muted-foreground", bg: "bg-muted" },
          ]).map((stat) => (
            <div key={stat.label} className="glass-card flex items-center gap-3 rounded-xl px-5 py-4">
              <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${stat.bg}`}>
                <stat.icon className={`h-5 w-5 ${stat.color}`} />
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{stat.label}</p>
                <p className="text-2xl font-semibold text-foreground">{stat.value}</p>
              </div>
            </div>
          ))}
        </motion.div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <div className="flex items-center justify-between mb-4">
            <TabsList className="h-auto gap-1 bg-card border border-border rounded-full p-1">
              <TabsTrigger
                value="agenda"
                className="rounded-full px-4 py-1.5 text-sm font-medium text-muted-foreground data-[state=active]:bg-secondary data-[state=active]:text-primary data-[state=active]:shadow-none"
              >
                <CalendarDays className="mr-2 h-4 w-4" /> Agenda
              </TabsTrigger>
              <TabsTrigger
                value="reports"
                className="rounded-full px-4 py-1.5 text-sm font-medium text-muted-foreground data-[state=active]:bg-secondary data-[state=active]:text-primary data-[state=active]:shadow-none"
              >
                <BarChart3 className="mr-2 h-4 w-4" /> Relatórios
              </TabsTrigger>
              {cfg?.relatorioAgenda && (
                <TabsTrigger
                  value="lista"
                  className="rounded-full px-4 py-1.5 text-sm font-medium text-muted-foreground data-[state=active]:bg-secondary data-[state=active]:text-primary data-[state=active]:shadow-none"
                >
                  <ListFilter className="mr-2 h-4 w-4" /> Lista e exportação
                </TabsTrigger>
              )}
            </TabsList>
          </div>

          <TabsContent value="agenda" className="space-y-6 mt-0">
            <CalendarHeader
              currentDate={currentDate}
              view={view}
              onPrev={handlePrev}
              onNext={handleNext}
              onToday={() => setCurrentDate(new Date())}
              onViewChange={setView}
              onCreate={() => setCreateOpen(true)}
              onManageCategorias={() => setCategoriasOpen(true)}
              onManageProcedimentos={() => setProcedimentosOpen(true)}
              onManageFeriados={() => setFeriadosOpen(true)}
            />

            {/* O que cada cor quer dizer. O Leo perguntou isso no grupo em
                19/11: a agenda passa a responder sozinha. */}
            {cfg?.comparecimento && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  Como ler a agenda
                </span>
                {LEGENDA_COMPARECIMENTO.map((l) => {
                  const tone = deriveStatus(
                    l.key === "compareceu"
                      ? { Presenca: "Compareceu" }
                      : l.key === "faltou"
                        ? { Presenca: "Faltou (não justificada)" }
                        : l.key === "aguardando"
                          ? { Comparecimento_Perguntado_Em: "x" }
                          : l.key === "a_marcar"
                            ? { parsedDate: new Date(Date.now() - 24 * 3600 * 1000) }
                            : { parsedDate: new Date(Date.now() + 24 * 3600 * 1000) },
                    { comparecimento: true },
                  ).tone;
                  return (
                    <span
                      key={l.key}
                      title={l.ajuda}
                      className={cn("rounded-full px-2.5 py-1 text-[11px] font-semibold", TONE_CHIP[tone])}
                    >
                      {l.label}
                    </span>
                  );
                })}
              </div>
            )}

            {(cfg?.busca || cfg?.filtroProfissional || legenda.length > 0) && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                {(cfg?.busca || cfg?.filtroProfissional) && (
                  <div className="flex flex-wrap items-center gap-3">
                    {cfg?.busca && (
                      <div className="relative w-72 max-w-full">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          value={busca}
                          onChange={(e) => setBusca(e.target.value)}
                          placeholder="Buscar paciente por nome ou telefone..."
                          className="border-border bg-card pl-9 pr-8"
                        />
                        {busca && (
                          <button
                            type="button"
                            onClick={() => setBusca("")}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                            aria-label="Limpar busca"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    )}
                    {cfg?.filtroProfissional && (
                      <Select value={fisio || "__todos__"} onValueChange={(v) => setFisio(v === "__todos__" ? "" : v)}>
                        <SelectTrigger className="w-60 border-border bg-card">
                          <SelectValue placeholder="Fisioterapeuta" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__todos__">Todos os profissionais</SelectItem>
                          {profissionaisFiltro.map((n) => (
                            <SelectItem key={n} value={n}>{n}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                    {(busca.trim() || fisio) && (
                      <span className="text-xs font-medium text-muted-foreground">
                        {/* Enquanto o histórico completo não chega, a contagem é só
                            da janela carregada. Dizer isso evita o pior erro de
                            leitura possível numa busca: concluir que o paciente
                            não existe. */}
                        {isFetchingTudo && !agendamentosTudo ? (
                          <>buscando no histórico completo...</>
                        ) : (
                          <>
                            {agendamentosVisiveis.length}{" "}
                            {agendamentosVisiveis.length === 1 ? "agendamento encontrado" : "agendamentos encontrados"}
                          </>
                        )}
                      </span>
                    )}
                  </div>
                )}
                {legenda.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {legenda.map((c) => {
                      // Com o filtro ligado o chip vira botão (toggle pelo primeiro
                      // nome); fica ativo também quando o dropdown escolheu o nome
                      // completo que começa com ele.
                      const ativo =
                        !!cfg?.filtroProfissional && !!fisio && normalizarTexto(fisio).startsWith(normalizarTexto(c.key));
                      const classes = cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold",
                        ativo ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-foreground",
                      );
                      return cfg?.filtroProfissional ? (
                        <button
                          key={c.key}
                          type="button"
                          onClick={() => setFisio(ativo ? "" : c.key)}
                          className={cn(classes, "transition-colors hover:border-primary/50")}
                        >
                          <span className={`h-2.5 w-2.5 rounded-full ${c.dot}`} />
                          {c.key}
                        </button>
                      ) : (
                        <span key={c.key} className={classes}>
                          <span className={`h-2.5 w-2.5 rounded-full ${c.dot}`} />
                          {c.key}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
              <motion.div key={`${view}-${currentDate.toISOString()}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
                {view === "month" && <MonthView currentDate={currentDate} agendamentos={agendamentosVisiveis} onEventClick={handleEventClick} onDayClick={(date) => { setCurrentDate(date); setView("day"); }} />}
                {view === "week" && <WeekView currentDate={currentDate} agendamentos={agendamentosVisiveis} onEventClick={handleEventClick} />}
                {view === "day" && <DayView currentDate={currentDate} agendamentos={agendamentosVisiveis} onEventClick={handleEventClick} />}
              </motion.div>

              <div className="space-y-6">
                {cfg?.comparecimento && (
                  <PresencasPendentesPanel agendamentos={agendamentosVisiveis} onEventClick={handleEventClick} />
                )}
                {cfg?.careflow && <CareflowSisoPanel agendamentos={agendamentos || []} />}
                <UpcomingAppointmentsPanel agendamentos={agendamentosVisiveis} onEventClick={handleEventClick} />
              </div>
            </div>
          </TabsContent>

          <TabsContent value="reports" className="mt-0">
            <ReportsView agendamentos={agendamentos || []} />
          </TabsContent>

          {/* Agenda em lista, com filtros e exportação Excel/PDF
              (config.relatorioAgenda). Lê o histórico inteiro, como os
              Relatórios. */}
          {cfg?.relatorioAgenda && (
            <TabsContent value="lista" className="mt-0">
              <AgendaListReport
                agendamentos={agendamentos || []}
                carregandoHistorico={!!cfg?.janelaData && isFetchingTudo && !agendamentosTudo}
              />
            </TabsContent>
          )}
        </Tabs>

        <EventDetailDialog
          event={selectedEvent}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          suggestions={suggestions}
          agendamentos={agendamentos || []}
        />
        <CreateAppointmentDialog open={createOpen} onOpenChange={setCreateOpen} suggestions={suggestions} />
        <CategoriasDialog open={categoriasOpen} onOpenChange={setCategoriasOpen} />
        <ProcedimentosDialog open={procedimentosOpen} onOpenChange={setProcedimentosOpen} />
        <FeriadosDialog open={feriadosOpen} onOpenChange={setFeriadosOpen} />
      </div>
    </div>
  );
};

export default UnitPanel;
