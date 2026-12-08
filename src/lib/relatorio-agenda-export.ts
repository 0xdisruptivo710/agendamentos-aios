// Exportação da lista da agenda em Excel (.xlsx) e PDF.
//
// As duas bibliotecas (exceljs ~1 MB, jspdf ~400 KB) entram por import()
// DENTRO das funções: só baixam quando alguém clica em exportar, e o painel
// das outras unidades não carrega nada disso.
import type {
  ColunaExport, LinhaRelatorio, ResumoRelatorio, Situacao,
} from "@/lib/relatorio-agenda";

export interface DadosExport {
  titulo: string;                                   // "OdontoCompany Vila Helena"
  arquivo: string;                                  // sem extensão
  linhas: LinhaRelatorio[];
  colunas: ColunaExport[];
  filtros: { rotulo: string; valor: string }[];
  resumo: ResumoRelatorio;
  geradoEm: string;                                 // "08/12/2026 13:40"
}

// Roxo da marca (--primary) e as cores de situação, as mesmas da agenda.
const MARCA = { hex: "4F46E5", rgb: [79, 70, 229] as [number, number, number] };
const COR_SITUACAO: Record<Situacao, { hex: string; rgb: [number, number, number] }> = {
  compareceu: { hex: "047857", rgb: [4, 120, 87] },
  faltou: { hex: "DC2626", rgb: [220, 38, 38] },
  desmarcou: { hex: "6B7280", rgb: [107, 114, 128] },
  aguardando: { hex: "B45309", rgb: [180, 83, 9] },
  sem_registro: { hex: "B45309", rgb: [180, 83, 9] },
  agendado: { hex: "4F46E5", rgb: [79, 70, 229] },
};

function baixar(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revogar na hora cancela o download em alguns navegadores.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function taxaTxt(t: number | null): string {
  return t == null ? "—" : `${t.toFixed(1).replace(".", ",")}%`;
}

// --- Excel ------------------------------------------------------------------

export async function exportarExcel(d: DadosExport): Promise<void> {
  const mod = await import("exceljs");
  // O build de navegador é UMD: dependendo do bundler vem em `default` ou solto.
  const ExcelJS = ((mod as unknown as { default?: typeof mod }).default ?? mod);
  const wb = new ExcelJS.Workbook();
  wb.created = new Date();

  // Aba 1: a lista.
  const ws = wb.addWorksheet("Agenda");
  const n = d.colunas.length;
  ws.columns = d.colunas.map((c) => ({ width: c.largura }));

  ws.mergeCells(1, 1, 1, n);
  const titulo = ws.getCell(1, 1);
  titulo.value = `Relatório da agenda · ${d.titulo}`;
  titulo.font = { bold: true, size: 14, color: { argb: `FF${MARCA.hex}` } };
  ws.getRow(1).height = 24;

  ws.mergeCells(2, 1, 2, n);
  const sub = ws.getCell(2, 1);
  sub.value =
    d.filtros.map((f) => `${f.rotulo}: ${f.valor}`).join("  |  ") +
    `  |  ${d.linhas.length} agendamento${d.linhas.length === 1 ? "" : "s"}  |  gerado em ${d.geradoEm}`;
  sub.font = { size: 10, color: { argb: "FF6B7280" } };
  sub.alignment = { wrapText: true, vertical: "top" };
  ws.getRow(2).height = 30;

  const LINHA_CABECALHO = 4;
  const head = ws.getRow(LINHA_CABECALHO);
  d.colunas.forEach((c, i) => {
    const cell = head.getCell(i + 1);
    cell.value = c.titulo;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${MARCA.hex}` } };
    cell.alignment = { vertical: "middle", wrapText: true };
  });
  head.height = 22;

  const idxSituacao = d.colunas.findIndex((c) => c.titulo === "Situação");
  d.linhas.forEach((l, r) => {
    const row = ws.getRow(LINHA_CABECALHO + 1 + r);
    d.colunas.forEach((c, i) => {
      const cell = row.getCell(i + 1);
      cell.value = c.valor(l);
      cell.alignment = { vertical: "top", wrapText: true };
      if (r % 2 === 1) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF5F5FB" } };
    });
    if (idxSituacao >= 0) {
      row.getCell(idxSituacao + 1).font = { bold: true, color: { argb: `FF${COR_SITUACAO[l.situacao].hex}` } };
    }
  });

  // Cabeçalho fixo ao rolar e filtro do próprio Excel em todas as colunas.
  ws.views = [{ state: "frozen", ySplit: LINHA_CABECALHO }];
  ws.autoFilter = {
    from: { row: LINHA_CABECALHO, column: 1 },
    to: { row: LINHA_CABECALHO + Math.max(d.linhas.length, 1), column: n },
  };
  ws.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };

  // Aba 2: o resumo, para o número fechar sem precisar contar linha.
  const rs = wb.addWorksheet("Resumo");
  rs.columns = [{ width: 38 }, { width: 44 }];
  const secao = (texto: string) => {
    const row = rs.addRow([texto]);
    row.getCell(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    row.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${MARCA.hex}` } };
    row.getCell(2).fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${MARCA.hex}` } };
  };
  const t = rs.addRow([`Relatório da agenda · ${d.titulo}`]);
  t.getCell(1).font = { bold: true, size: 14, color: { argb: `FF${MARCA.hex}` } };
  rs.addRow([`Gerado em ${d.geradoEm}`]).getCell(1).font = { size: 10, color: { argb: "FF6B7280" } };
  rs.addRow([]);

  secao("Filtros aplicados");
  for (const f of d.filtros) rs.addRow([f.rotulo, f.valor]);
  rs.addRow([]);

  secao("Por situação");
  for (const s of d.resumo.porSituacao) {
    const row = rs.addRow([s.label, s.total]);
    row.getCell(1).font = { bold: true, color: { argb: `FF${COR_SITUACAO[s.key].hex}` } };
  }
  rs.addRow(["Total", d.resumo.total]).font = { bold: true };
  rs.addRow(["Taxa de comparecimento (compareceu ÷ compareceu + faltou)", taxaTxt(d.resumo.taxaComparecimento)]);
  rs.addRow([]);

  secao("Por quem agendou");
  for (const q of d.resumo.porQuem) rs.addRow([q.nome, q.total]);
  rs.addRow(["Total", d.resumo.total]).font = { bold: true };
  rs.getColumn(2).alignment = { horizontal: "left" };

  const buffer = await wb.xlsx.writeBuffer();
  baixar(
    new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    `${d.arquivo}.xlsx`,
  );
}

// --- PDF --------------------------------------------------------------------

// A fonte padrão do PDF só tem Latin-1. Emoji e aspas tipográficas digitados no
// nome ou na anotação sairiam como lixo, então trocam por equivalente simples
// ou somem. Acentos do português estão em Latin-1 e passam intactos.
export function textoPdf(s: string): string {
  return s
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\s+/g, " ")
    .replace(/[^\u0020-\u00FF]/g, "")
    .replace(/ {2,}/g, " ")
    .trim();
}

export async function exportarPdf(d: DadosExport): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const largura = doc.internal.pageSize.getWidth();
  const altura = doc.internal.pageSize.getHeight();
  const M = 28;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(...MARCA.rgb);
  doc.text(textoPdf(`Relatório da agenda - ${d.titulo}`), M, 34);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(90, 90, 100);
  let y = 50;
  const linhaTexto = (txt: string) => {
    const partes = doc.splitTextToSize(textoPdf(txt), largura - 2 * M) as string[];
    doc.text(partes, M, y);
    y += partes.length * 11;
  };
  linhaTexto(d.filtros.map((f) => `${f.rotulo}: ${f.valor}`).join("   |   "));
  linhaTexto(
    `Total: ${d.resumo.total}   |   ` +
      d.resumo.porSituacao.filter((s) => s.total > 0).map((s) => `${s.label}: ${s.total}`).join("   |   ") +
      `   |   Taxa de comparecimento: ${taxaTxt(d.resumo.taxaComparecimento).replace("—", "-")}`,
  );
  linhaTexto("Quem agendou: " + d.resumo.porQuem.map((q) => `${q.nome}: ${q.total}`).join("   |   "));

  const colunas = d.colunas.filter((c) => !c.soExcel);
  const pesoTotal = colunas.reduce((acc, c) => acc + c.largura, 0);
  const util = largura - 2 * M;
  const idxSituacao = colunas.findIndex((c) => c.titulo === "Situação");

  autoTable(doc, {
    startY: y + 2,
    margin: { left: M, right: M, top: M, bottom: 30 },
    head: [colunas.map((c) => c.titulo)],
    body: d.linhas.map((l) => colunas.map((c) => textoPdf(c.valor(l)))),
    styles: { font: "helvetica", fontSize: 7, cellPadding: 3, overflow: "linebreak", valign: "top", textColor: [30, 30, 40] },
    headStyles: { fillColor: MARCA.rgb, textColor: [255, 255, 255], fontStyle: "bold", fontSize: 7.5 },
    alternateRowStyles: { fillColor: [245, 245, 251] },
    columnStyles: Object.fromEntries(
      colunas.map((c, i) => [i, { cellWidth: (c.largura / pesoTotal) * util }]),
    ),
    didParseCell: (data) => {
      if (data.section !== "body" || data.column.index !== idxSituacao) return;
      const linha = d.linhas[data.row.index];
      if (!linha) return;
      data.cell.styles.textColor = COR_SITUACAO[linha.situacao].rgb;
      data.cell.styles.fontStyle = "bold";
    },
  });

  // Rodapé com "Página X de Y": só dá para escrever depois que a tabela
  // terminou, quando o total de páginas é conhecido.
  const paginas = doc.getNumberOfPages();
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(130, 130, 140);
    doc.text(textoPdf(`${d.titulo} - gerado em ${d.geradoEm}`), M, altura - 14);
    doc.text(`Página ${p} de ${paginas}`, largura - M, altura - 14, { align: "right" });
  }

  doc.save(`${d.arquivo}.pdf`);
}
