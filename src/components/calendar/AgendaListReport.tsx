import { useMemo, useState } from "react";
import { addDays, endOfMonth, format, startOfMonth, subDays, subMonths } from "date-fns";
import { motion } from "framer-motion";
import { FileSpreadsheet, FileText, Filter, ListChecks, Loader2, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Agendamento } from "@/hooks/useAgendamentos";
import { useUnit } from "@/context/UnitContext";
import { cn } from "@/lib/utils";
import {
  FILTROS_VAZIOS, SITUACOES, VAZIO,
  colunasExport, descreverFiltros, filtrarLinhas, montarLinhas, nomeArquivo, opcoesDeFiltro, resumir,
  type FiltrosRelatorio, type PresencaPor, type Situacao,
} from "@/lib/relatorio-agenda";

interface AgendaListReportProps {
  agendamentos: Agendamento[];
  // true enquanto o histórico completo ainda está chegando (config.janelaData):
  // a lista na tela é só a janela do calendário e o aviso evita exportar pela
  // metade achando que é tudo.
  carregandoHistorico?: boolean;
}

// Radix não aceita value="" num SelectItem: "sem filtro" viaja com sentinela.
const TODOS = "__todos__";
const POR_PAGINA = 50;

const CHIP_SITUACAO: Record<Situacao, { ativo: string; texto: string }> = {
  compareceu: { ativo: "border-emerald-500 bg-emerald-500/12 text-emerald-700", texto: "text-emerald-700" },
  faltou: { ativo: "border-destructive bg-destructive/10 text-destructive", texto: "text-destructive" },
  desmarcou: { ativo: "border-slate-400 bg-slate-400/15 text-slate-600", texto: "text-slate-600" },
  aguardando: { ativo: "border-amber-500 bg-amber-400/12 text-amber-600", texto: "text-amber-600" },
  sem_registro: { ativo: "border-amber-500 bg-amber-400/12 text-amber-600", texto: "text-amber-600" },
  agendado: { ativo: "border-primary bg-primary/10 text-primary", texto: "text-primary" },
};

const iso = (d: Date) => format(d, "yyyy-MM-dd");

function formatPercent(v: number) {
  return `${v.toFixed(1).replace(".", ",")}%`;
}

export function AgendaListReport({ agendamentos, carregandoHistorico }: AgendaListReportProps) {
  const unit = useUnit();
  const cfg = unit.config;

  // Abre no mês corrente inteiro: é o recorte que a clínica fecha, e já inclui
  // as consultas que ainda vão acontecer.
  const [filtros, setFiltros] = useState<FiltrosRelatorio>(() => ({
    de: iso(startOfMonth(new Date())),
    ate: iso(endOfMonth(new Date())),
    ...FILTROS_VAZIOS,
  }));
  const [visiveis, setVisiveis] = useState(POR_PAGINA);
  const [exportando, setExportando] = useState<"" | "excel" | "pdf">("");

  const set = (parcial: Partial<FiltrosRelatorio>) => {
    setFiltros((f) => ({ ...f, ...parcial }));
    setVisiveis(POR_PAGINA);
  };

  const todas = useMemo(
    () => montarLinhas(agendamentos, { canais: cfg?.canais }),
    [agendamentos, cfg?.canais],
  );
  const opcoes = useMemo(() => opcoesDeFiltro(todas), [todas]);
  const linhas = useMemo(() => filtrarLinhas(todas, filtros), [todas, filtros]);
  // A taxa só faz sentido quando compareceu E faltou estão na lista. Filtrando
  // só "Faltou" ela sairia 0,0%, como se ninguém tivesse vindo.
  const taxaValida =
    filtros.situacoes.length === 0 ||
    (filtros.situacoes.includes("compareceu") && filtros.situacoes.includes("faltou"));
  const resumo = useMemo(() => {
    const r = resumir(linhas);
    return taxaValida ? r : { ...r, taxaComparecimento: null };
  }, [linhas, taxaValida]);

  // A coluna/filtro de unidade só aparece onde a tabela mistura clínicas (a
  // visão geral); nas agendas por unidade seria o mesmo nome em toda linha.
  const comUnidade = opcoes.unidades.length > 1;
  const comProfissional = opcoes.profissionais.length > 0;

  const periodo = (de: Date, ate: Date) => set({ de: iso(de), ate: iso(ate) });
  const hoje = new Date();
  const atalhos: { label: string; aplicar: () => void }[] = [
    { label: "Hoje", aplicar: () => periodo(hoje, hoje) },
    { label: "7 dias", aplicar: () => periodo(subDays(hoje, 6), hoje) },
    { label: "30 dias", aplicar: () => periodo(subDays(hoje, 29), hoje) },
    { label: "Este mês", aplicar: () => periodo(startOfMonth(hoje), endOfMonth(hoje)) },
    { label: "Mês passado", aplicar: () => periodo(startOfMonth(subMonths(hoje, 1)), endOfMonth(subMonths(hoje, 1))) },
    { label: "Próximos 7 dias", aplicar: () => periodo(hoje, addDays(hoje, 7)) },
    { label: "Tudo", aplicar: () => set({ de: "", ate: "" }) },
  ];

  const alternarSituacao = (s: Situacao) =>
    set({
      situacoes: filtros.situacoes.includes(s)
        ? filtros.situacoes.filter((x) => x !== s)
        : [...filtros.situacoes, s],
    });

  const temFiltroExtra =
    filtros.situacoes.length > 0 || !!filtros.quem || !!filtros.unidade || !!filtros.tipo ||
    !!filtros.origem || !!filtros.profissional || !!filtros.presencaPor || !!filtros.busca.trim();

  const exportar = async (formato: "excel" | "pdf") => {
    if (!linhas.length || exportando) return;
    setExportando(formato);
    try {
      const dados = {
        titulo: unit.label,
        arquivo: nomeArquivo(unit.slug, filtros),
        linhas,
        colunas: colunasExport({ comUnidade, comProfissional }),
        filtros: descreverFiltros(filtros),
        resumo,
        geradoEm: format(new Date(), "dd/MM/yyyy HH:mm"),
      };
      // As bibliotecas de planilha e PDF só são baixadas neste clique.
      const { exportarExcel, exportarPdf } = await import("@/lib/relatorio-agenda-export");
      if (formato === "excel") await exportarExcel(dados);
      else await exportarPdf(dados);
      toast.success(`${linhas.length} agendamento${linhas.length === 1 ? "" : "s"} exportado${linhas.length === 1 ? "" : "s"}`);
    } catch (e) {
      toast.error(`Não foi possível exportar: ${(e as Error)?.message || "erro desconhecido"}`);
    } finally {
      setExportando("");
    }
  };

  const rotulo = "text-[10px] uppercase tracking-[0.12em] text-muted-foreground";

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      {/* Filtros */}
      <div className="glass-card space-y-4 rounded-xl p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex items-center gap-2">
            <Filter className="h-5 w-5 text-primary" />
            <h3 className="text-base font-medium text-foreground">Filtros da lista</h3>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label className={rotulo}>Período vale para</Label>
              <Select value={filtros.base} onValueChange={(v) => set({ base: v as FiltrosRelatorio["base"] })}>
                <SelectTrigger className="h-10 w-[230px] border-border bg-card"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="consulta">Data da consulta</SelectItem>
                  <SelectItem value="marcacao">Dia em que foi marcado</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className={rotulo}>De</Label>
              <Input type="date" value={filtros.de} onChange={(e) => set({ de: e.target.value })} className="border-border bg-card" />
            </div>
            <div className="space-y-1">
              <Label className={rotulo}>Até</Label>
              <Input type="date" value={filtros.ate} onChange={(e) => set({ ate: e.target.value })} className="border-border bg-card" />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-1">
          {atalhos.map((a) => (
            <Button key={a.label} variant="outline" size="sm" onClick={a.aplicar}>{a.label}</Button>
          ))}
        </div>

        {/* Situação: vários ao mesmo tempo (ex.: Faltou + Desmarcou). Nenhum
            marcado = todas. */}
        <div className="space-y-2 border-t border-border pt-4">
          <Label className={rotulo}>Situação (marque uma ou mais)</Label>
          <div className="flex flex-wrap gap-2">
            {SITUACOES.map((s) => {
              const ativo = filtros.situacoes.includes(s.key);
              return (
                <button
                  key={s.key}
                  type="button"
                  title={s.ajuda}
                  aria-pressed={ativo}
                  onClick={() => alternarSituacao(s.key)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                    ativo ? CHIP_SITUACAO[s.key].ativo : "border-border bg-card text-muted-foreground hover:border-primary/50",
                  )}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3 border-t border-border pt-4">
          <FiltroSelect
            label="Quem agendou"
            todos="Todos"
            value={filtros.quem}
            onChange={(v) => set({ quem: v })}
            opcoes={opcoes.quem}
          />
          {comUnidade ? (
            <FiltroSelect
              label="Unidade"
              todos="Todas as unidades"
              value={filtros.unidade}
              onChange={(v) => set({ unidade: v })}
              opcoes={opcoes.unidades}
            />
          ) : null}
          <FiltroSelect
            label="Tipo"
            todos="Todos os tipos"
            value={filtros.tipo}
            onChange={(v) => set({ tipo: v })}
            opcoes={opcoes.tipos}
            comVazio={opcoes.temTipoVazio}
          />
          {cfg?.origem ? (
            <FiltroSelect
              label="Origem"
              todos="Convênio e particular"
              value={filtros.origem}
              onChange={(v) => set({ origem: v })}
              opcoes={opcoes.origens}
              comVazio={opcoes.temOrigemVazia}
            />
          ) : null}
          {comProfissional ? (
            <FiltroSelect
              label="Profissional"
              todos="Todos os profissionais"
              value={filtros.profissional}
              onChange={(v) => set({ profissional: v })}
              opcoes={opcoes.profissionais}
              comVazio={opcoes.temProfissionalVazio}
            />
          ) : null}
          {cfg?.comparecimento ? (
            <div className="space-y-1">
              <Label className={rotulo}>Presença registrada por</Label>
              <Select
                value={filtros.presencaPor || TODOS}
                onValueChange={(v) => set({ presencaPor: (v === TODOS ? "" : v) as PresencaPor })}
              >
                <SelectTrigger className="h-10 w-[200px] border-border bg-card"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODOS}>Qualquer um</SelectItem>
                  <SelectItem value="paciente">Paciente (bot)</SelectItem>
                  <SelectItem value="recepcao">Recepção</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : null}
          <div className="space-y-1">
            <Label className={rotulo}>Paciente</Label>
            <div className="relative w-64 max-w-full">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={filtros.busca}
                onChange={(e) => set({ busca: e.target.value })}
                placeholder="Nome ou telefone..."
                className="border-border bg-card pl-9"
              />
            </div>
          </div>
          {temFiltroExtra ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-10"
              onClick={() => set({ ...FILTROS_VAZIOS, base: filtros.base })}
            >
              <X className="mr-1 h-3.5 w-3.5" /> Limpar filtros
            </Button>
          ) : null}
        </div>
      </div>

      {/* Resumo + exportação */}
      <div className="glass-card space-y-4 rounded-xl p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <ListChecks className="h-4 w-4 text-primary" />
              <h3 className="text-base font-medium text-foreground">
                {resumo.total} agendamento{resumo.total === 1 ? "" : "s"} na lista
              </h3>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {descreverFiltros(filtros).map((f) => `${f.rotulo}: ${f.valor}`).join(" · ")}
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button variant="outline" size="sm" onClick={() => exportar("excel")} disabled={!linhas.length || !!exportando}>
              {exportando === "excel"
                ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                : <FileSpreadsheet className="mr-1.5 h-4 w-4" />}
              Exportar Excel
            </Button>
            <Button variant="outline" size="sm" onClick={() => exportar("pdf")} disabled={!linhas.length || !!exportando}>
              {exportando === "pdf"
                ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                : <FileText className="mr-1.5 h-4 w-4" />}
              Exportar PDF
            </Button>
          </div>
        </div>

        {carregandoHistorico ? (
          <div className="flex items-center gap-2 rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs text-amber-700">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Carregando o histórico completo. Por enquanto a lista só tem os meses próximos; espere terminar antes de exportar.
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
          {resumo.porSituacao.map((s) => (
            <div key={s.key} className="rounded-xl border border-border bg-card p-3">
              <p className={rotulo}>{s.label}</p>
              <p className={cn("text-xl font-semibold", CHIP_SITUACAO[s.key].texto)}>{s.total}</p>
            </div>
          ))}
          <div className="rounded-xl border border-border bg-card p-3">
            <p className={rotulo}>Comparecimento</p>
            <p className="text-xl font-semibold text-foreground">
              {resumo.taxaComparecimento == null ? "—" : formatPercent(resumo.taxaComparecimento)}
            </p>
          </div>
        </div>

        {resumo.porQuem.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className={rotulo}>Quem agendou</span>
            {resumo.porQuem.map((q) => (
              <span key={q.nome} className="flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs">
                <span className="text-foreground">{q.nome}</span>
                <span className="font-semibold text-primary">{q.total}</span>
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {/* Lista */}
      <div className="glass-card rounded-xl p-5">
        {linhas.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            Nenhum agendamento com esses filtros. Amplie o período ou limpe os filtros.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Hora</TableHead>
                    <TableHead>Paciente</TableHead>
                    <TableHead>Telefone</TableHead>
                    {comUnidade ? <TableHead>Unidade</TableHead> : null}
                    <TableHead>Situação</TableHead>
                    <TableHead>Motivo / justificativa</TableHead>
                    <TableHead>Quem agendou</TableHead>
                    <TableHead>Marcado em</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Procedimento</TableHead>
                    {cfg?.origem ? <TableHead>Origem</TableHead> : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {linhas.slice(0, visiveis).map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="whitespace-nowrap tabular-nums">{l.dataTxt || "—"}</TableCell>
                      <TableCell className="whitespace-nowrap tabular-nums">{l.hora || "—"}</TableCell>
                      <TableCell className="font-medium text-foreground">{l.paciente || "—"}</TableCell>
                      <TableCell className="whitespace-nowrap tabular-nums">{l.telefone || "—"}</TableCell>
                      {comUnidade ? <TableCell className="whitespace-nowrap">{l.unidade}</TableCell> : null}
                      <TableCell className={cn("whitespace-nowrap font-semibold", CHIP_SITUACAO[l.situacao].texto)}>
                        {l.situacaoLabel}
                      </TableCell>
                      <TableCell className="max-w-[240px] text-muted-foreground">{l.detalhe}</TableCell>
                      <TableCell className="whitespace-nowrap">{l.quem}</TableCell>
                      <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">{l.marcadoEmTxt}</TableCell>
                      <TableCell className="whitespace-nowrap">{l.tipo}</TableCell>
                      <TableCell className="max-w-[220px]">{l.procedimento}</TableCell>
                      {cfg?.origem ? <TableCell className="whitespace-nowrap">{l.origem}</TableCell> : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="mt-4 flex flex-col items-center gap-2 text-xs text-muted-foreground sm:flex-row sm:justify-between">
              <span>
                Mostrando {Math.min(visiveis, linhas.length)} de {linhas.length}. A exportação leva todos os {linhas.length}.
              </span>
              {visiveis < linhas.length ? (
                <Button variant="outline" size="sm" onClick={() => setVisiveis((v) => v + POR_PAGINA)}>
                  Mostrar mais {Math.min(POR_PAGINA, linhas.length - visiveis)}
                </Button>
              ) : null}
            </div>
          </>
        )}
      </div>
    </motion.div>
  );
}

interface FiltroSelectProps {
  label: string;
  todos: string;
  value: string;
  onChange: (v: string) => void;
  opcoes: string[];
  comVazio?: boolean; // oferece "(não informado)" para achar o que ficou em branco
}

function FiltroSelect({ label, todos, value, onChange, opcoes, comVazio }: FiltroSelectProps) {
  return (
    <div className="space-y-1">
      <Label className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">{label}</Label>
      <Select value={value || TODOS} onValueChange={(v) => onChange(v === TODOS ? "" : v)}>
        <SelectTrigger className="h-10 w-[230px] border-border bg-card"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={TODOS}>{todos}</SelectItem>
          {opcoes.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
          {comVazio ? <SelectItem value={VAZIO}>(não informado)</SelectItem> : null}
        </SelectContent>
      </Select>
    </div>
  );
}
