// Janela de datas que o painel realmente pede ao servidor.
//
// Por que existe: "Data" é texto "dd/MM/yyyy HH:mm", então até 08/12/2026 não
// havia como filtrar por período no PostgREST e o painel baixava a tabela
// INTEIRA a cada abertura — OdontoCompany Vila Helena 973 linhas / 586 KB, das
// quais o mês na tela usava 77. A migração odonto_agenda_data_key_sortable criou
// a coluna gerada `data_key` ("yyyy-MM-dd HH:mm", que compara como texto) e isto
// calcula o intervalo a pedir.
//
// A janela acompanha o mês na tela (currentDate). Fixá-la em "hoje" faria o mês
// navegado aparecer VAZIO em vez de lento, que é pior: agenda vazia é lida como
// perda de dado.

export interface JanelaAgenda {
  de: string;           // "yyyy-MM-dd" — primeiro dia DENTRO da janela
  ateExclusivo: string; // "yyyy-MM-dd" — primeiro dia FORA da janela
}

// Folga para trás: cobre a fila de presenças pendentes (7 dias) e o relatório do
// mês passado, que a clínica abre por hábito.
const MESES_ATRAS = 2;
// Folga para frente: tem de cobrir TODA sessão futura do paciente, porque o
// painel propaga remarcação e exclusão para "as futuras" usando a lista que está
// carregada — uma sessão fora da janela seria silenciosamente ignorada. Medido em
// 08/12/2026: o agendamento mais distante das duas unidades era 21/12/2026, 13
// dias à frente. 6 meses dá folga de ordem de grandeza sobre isso.
const MESES_FRENTE = 6;

// Data local em "yyyy-MM-dd". NÃO usar toISOString(): ela converte para UTC e no
// fuso do Brasil joga o dia 1 às 00:00 para o dia 30 do mês anterior.
function iso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dia}`;
}

// A janela é a UNIÃO do mês navegado com o mês de hoje: os painéis da direita
// (presenças pendentes, próximos agendamentos) e os cartões do topo falam sempre
// de HOJE, não do mês que está na tela.
export function janelaDoPainel(currentDate: Date, hoje: Date = new Date()): JanelaAgenda {
  const inicioNavegado = new Date(currentDate.getFullYear(), currentDate.getMonth() - MESES_ATRAS, 1);
  const inicioHoje = new Date(hoje.getFullYear(), hoje.getMonth() - MESES_ATRAS, 1);
  const de = inicioNavegado < inicioHoje ? inicioNavegado : inicioHoje;

  // Dia 1 do mês seguinte ao último mês incluído: limite EXCLUSIVO, para que
  // "2026-12-31 15:00" ainda caia dentro de uma janela que termina em dezembro.
  const fimNavegado = new Date(currentDate.getFullYear(), currentDate.getMonth() + MESES_FRENTE + 1, 1);
  const fimHoje = new Date(hoje.getFullYear(), hoje.getMonth() + MESES_FRENTE + 1, 1);
  const ate = fimNavegado > fimHoje ? fimNavegado : fimHoje;

  return { de: iso(de), ateExclusivo: iso(ate) };
}
