import { useMemo } from "react";
import { careflowFalhou } from "@/lib/careflow";
import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  format,
  isSameMonth,
  isToday,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { motion } from "framer-motion";
import type { Agendamento } from "@/hooks/useAgendamentos";
import { buildDayIndex, dayKeyFromDate, formatAgendamentoTime } from "@/lib/agendamento-date";
import { deriveStatus, type StatusTone } from "@/lib/agendamento-status";
import { corDoProfissional } from "@/lib/profissional-cores";
import { useCoresProfissionais } from "@/hooks/useAtendentes";
import { useUnit } from "@/context/UnitContext";

interface MonthViewProps {
  currentDate: Date;
  agendamentos: Agendamento[];
  onEventClick: (event: Agendamento) => void;
  onDayClick: (date: Date) => void;
}

const TONE_PILL: Record<StatusTone, string> = {
  presente: "bg-emerald-500/12 text-emerald-700",
  success: "bg-green-400/12 text-green-600",
  danger: "bg-destructive/10 text-destructive",
  warning: "bg-amber-400/12 text-amber-600",
  primary: "bg-primary/12 text-primary",
  // Pendente = roxo da marca (antes cinza/muted).
  muted: "bg-primary/12 text-primary",
};

export function MonthView({ currentDate, agendamentos, onEventClick, onDayClick }: MonthViewProps) {
  const cores = useCoresProfissionais();
  // Fluxo de comparecimento (OdontoCompany): o chip/cor do card fala de
  // presença (compareceu, faltou, aguardando resposta do paciente), e não
  // de "confirmado/pendente", que só dizia por onde a linha nasceu.
  const comparecimento = !!useUnit().config?.comparecimento;
  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(currentDate);
  const calStart = startOfWeek(monthStart, { locale: ptBR });
  const calEnd = endOfWeek(monthEnd, { locale: ptBR });
  const days = eachDayOfInterval({ start: calStart, end: calEnd });
  const weekDays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

  // Índice dia -> eventos (O(N) uma vez) em vez de filtrar+parsear a lista
  // inteira para cada uma das 42 células a cada render (era o que travava
  // o painel com 1000+ agendamentos).
  const eventsByDay = useMemo(() => buildDayIndex(agendamentos), [agendamentos]);
  const getEventsForDay = (day: Date) => eventsByDay.get(dayKeyFromDate(day)) ?? [];

  return (
    <div className="glass-card overflow-hidden rounded-2xl">
      <div className="grid grid-cols-7 border-b border-border">
        {weekDays.map((d) => (
          <div key={d} className="py-3 text-center text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {days.map((day, i) => {
          const events = getEventsForDay(day);
          const inMonth = isSameMonth(day, currentDate);
          const today = isToday(day);

          return (
            <motion.div
              key={day.toISOString()}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: i * 0.004 }}
              onClick={() => onDayClick(day)}
              className={`min-h-[120px] border-b border-r border-border/50 p-2 transition-all cursor-pointer hover:bg-secondary/50 ${
                inMonth ? "opacity-100" : "opacity-35"
              } ${today ? "bg-primary/5" : ""}`}
            >
              <div className={`mb-2 flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                today ? "bg-primary text-primary-foreground" : "text-foreground/80"
              }`}>
                {format(day, "d")}
              </div>

              <div className="space-y-1.5">
                {events.slice(0, 3).map((event) => {
                  const prof = corDoProfissional(cores, event.Responsavel_Atendimento);
                  return (
                  <button
                    key={event.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEventClick(event);
                    }}
                    className={`w-full rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold leading-tight transition-all hover:brightness-95 ${TONE_PILL[deriveStatus(event, { comparecimento }).tone]}`}
                  >
                    <span className="flex items-center gap-1">
                      {prof && <span className={`h-2 w-2 shrink-0 rounded-full ${prof.dot}`} title={prof.key} />}
                      {formatAgendamentoTime(event.parsedDate)}
                    </span>
                    <span className="mt-0.5 block truncate">{(event.infosoft_status?.startsWith("ERRO") || careflowFalhou(event.careflow_status)) && "⚠️ "}{event.Nome || "Sem nome"}</span>
                  </button>
                  );
                })}
                {events.length > 3 && (
                  <span className="pl-1 text-[10px] font-semibold text-primary">+{events.length - 3} agendamentos</span>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
