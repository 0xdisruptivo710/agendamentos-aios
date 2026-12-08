import { describe, it, expect } from "vitest";
import { janelaDoPainel } from "./agenda-janela";

// Referência fixa: 08/12/2026, o dia em que a lentidão foi diagnosticada.
const HOJE = new Date(2026, 11, 8);

describe("janelaDoPainel — mês na tela é o mês de hoje", () => {
  it("abre 2 meses atrás, no dia 1", () => {
    expect(janelaDoPainel(HOJE, HOJE).de).toBe("2026-10-01");
  });
  it("fecha no dia 1 do mês seguinte ao 6º mês à frente (limite exclusivo)", () => {
    expect(janelaDoPainel(HOJE, HOJE).ateExclusivo).toBe("2027-07-01");
  });
});

describe("janelaDoPainel — navegação", () => {
  it("navegar para o passado estende para trás e MANTÉM a cobertura de hoje", () => {
    const j = janelaDoPainel(new Date(2026, 2, 15), HOJE); // março/2026
    expect(j.de).toBe("2026-01-01");
    expect(j.ateExclusivo).toBe("2027-07-01"); // continua cobrindo hoje + 6 meses
  });
  it("navegar para o futuro estende para frente e MANTÉM a cobertura de hoje", () => {
    const j = janelaDoPainel(new Date(2027, 5, 10), HOJE); // junho/2027
    expect(j.de).toBe("2026-10-01"); // continua cobrindo hoje - 2 meses
    expect(j.ateExclusivo).toBe("2028-01-01"); // jun/2027 + 6 meses + 1 = jan/2028
  });
});

describe("janelaDoPainel — contrato com data_key", () => {
  // data_key é "yyyy-MM-dd HH:mm". O limite superior é EXCLUSIVO justamente para
  // que a última consulta do último dia da janela não caia fora: com limite
  // inclusivo "2027-06-30", a string "2027-06-30 15:00" seria MAIOR e sumiria.
  const dentro = (k: string, j: { de: string; ateExclusivo: string }) =>
    k >= j.de && k < j.ateExclusivo;

  const j = janelaDoPainel(HOJE, HOJE);

  it("pega a consulta das 15:00 do último dia da janela", () => {
    expect(dentro("2027-06-30 15:00", j)).toBe(true);
  });
  it("pega a consulta das 00:00 do primeiro dia da janela", () => {
    expect(dentro("2026-10-01 00:00", j)).toBe(true);
  });
  it("não pega o dia anterior ao início", () => {
    expect(dentro("2026-09-30 23:59", j)).toBe(false);
  });
  it("não pega o primeiro dia fora", () => {
    expect(dentro("2027-07-01 08:00", j)).toBe(false);
  });
  it("cobre o agendamento mais distante que existia em 08/12/2026 (21/12)", () => {
    expect(dentro("2026-12-21 09:00", j)).toBe(true);
  });
});

describe("janelaDoPainel — virada de ano e fuso", () => {
  it("atravessa o ano sem estourar o mês", () => {
    const j = janelaDoPainel(new Date(2027, 0, 15), new Date(2027, 0, 15));
    expect(j.de).toBe("2026-11-01");
    expect(j.ateExclusivo).toBe("2027-08-01");
  });
  // toISOString() converteria 01/10 00:00 BRT em 01/10 03:00 UTC — e no horário
  // de verão antigo (UTC-2/-3) podia voltar para 30/09. A data é formatada por
  // componentes locais justamente para o dia 1 continuar sendo o dia 1.
  it("o início é sempre dia 01, nunca o 30/31 do mês anterior", () => {
    for (let m = 0; m < 12; m++) {
      const ref = new Date(2027, m, 15);
      expect(janelaDoPainel(ref, ref).de.slice(-2)).toBe("01");
      expect(janelaDoPainel(ref, ref).ateExclusivo.slice(-2)).toBe("01");
    }
  });
});
