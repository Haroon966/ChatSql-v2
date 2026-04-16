"use client";

import { Document, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";
import * as XLSX from "xlsx";

import { APP_NAME } from "@/lib/constants";
import type { ColumnMeta, ReportResult } from "@/lib/types";

const styles = StyleSheet.create({
  page: { padding: 36, fontSize: 9, fontFamily: "Helvetica" },
  title: { fontSize: 16, marginBottom: 6, fontWeight: "bold" },
  meta: { fontSize: 9, color: "#555", marginBottom: 10 },
  summary: { fontSize: 10, marginBottom: 12, lineHeight: 1.4 },
  section: { fontSize: 10, marginTop: 8, marginBottom: 4, fontWeight: "bold" },
  row: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: "#ddd" },
  cell: { flex: 1, paddingVertical: 3, paddingHorizontal: 2, fontSize: 7 },
  headerCell: {
    flex: 1,
    paddingVertical: 4,
    paddingHorizontal: 2,
    fontSize: 7,
    fontWeight: "bold",
    backgroundColor: "#f0f0f0",
  },
  footer: {
    position: "absolute",
    bottom: 24,
    left: 36,
    right: 36,
    fontSize: 8,
    color: "#666",
    textAlign: "center",
  },
});

const ROWS_PER_PAGE = 26;

function chunkRows<T>(arr: T[], size: number): T[][] {
  const o: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    o.push(arr.slice(i, i + size));
  }
  return o;
}

function formatCell(v: unknown) {
  if (v == null) return "—";
  if (typeof v === "object") return JSON.stringify(v);
  const s = String(v);
  return s.length > 120 ? `${s.slice(0, 117)}…` : s;
}

function PageFooter() {
  return (
    <Text
      style={styles.footer}
      render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages} · ${APP_NAME}`}
      fixed
    />
  );
}

function ReportPdfDoc({
  reportName,
  ranAtLabel,
  summary,
  columns,
  rows,
  chartLabel,
  chartRows,
}: {
  reportName: string;
  ranAtLabel: string;
  summary: string;
  columns: ColumnMeta[];
  rows: Record<string, unknown>[];
  chartLabel: string;
  chartRows: { label: string; value: string }[];
}) {
  const colKeys = columns.map((c) => c.name);
  const slices = rows.length ? chunkRows(rows, ROWS_PER_PAGE) : [];

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <Text style={styles.title}>{reportName}</Text>
        <Text style={styles.meta}>{ranAtLabel}</Text>
        <Text style={styles.summary}>{summary}</Text>
        {chartRows.length > 0 ? (
          <>
            <Text style={styles.section}>{chartLabel}</Text>
            <View style={{ flexDirection: "row", marginBottom: 2 }}>
              <Text style={[styles.headerCell, { flex: 2 }]}>Label</Text>
              <Text style={[styles.headerCell, { flex: 1 }]}>Value</Text>
            </View>
            {chartRows.map((r, i) => (
              <View key={i} style={styles.row}>
                <Text style={[styles.cell, { flex: 2 }]}>{r.label}</Text>
                <Text style={[styles.cell, { flex: 1 }]}>{r.value}</Text>
              </View>
            ))}
          </>
        ) : null}
        {rows.length === 0 ? (
          <Text style={{ marginTop: 12 }}>No data rows in this run.</Text>
        ) : null}
        <PageFooter />
      </Page>

      {slices.map((slice, ci) => (
        <Page key={`d-${ci}`} size="A4" style={styles.page}>
          {ci === 0 ? <Text style={styles.section}>Data</Text> : null}
          {colKeys.length > 0 ? (
            <>
              <View style={{ flexDirection: "row" }}>
                {colKeys.map((k) => (
                  <Text key={k} style={styles.headerCell}>
                    {k}
                  </Text>
                ))}
              </View>
              {slice.map((row, ri) => (
                <View key={ri} style={styles.row}>
                  {colKeys.map((k) => (
                    <Text key={k} style={styles.cell}>
                      {formatCell(row[k])}
                    </Text>
                  ))}
                </View>
              ))}
            </>
          ) : (
            <Text>No column metadata for this result.</Text>
          )}
          <PageFooter />
        </Page>
      ))}
    </Document>
  );
}

function sanitizeFilename(name: string) {
  return name.replace(/[^\w\-]+/g, "_").slice(0, 80) || "report";
}

export async function downloadReportPdf(opts: {
  reportName: string;
  ranAtLabel: string;
  result: ReportResult;
}) {
  const { reportName, ranAtLabel, result } = opts;
  const chartRows =
    result.chartType !== "table" && result.chartData.length > 0
      ? result.chartData.map((d) => ({ label: String(d.label), value: String(d.value) }))
      : [];

  const blob = await pdf(
    <ReportPdfDoc
      reportName={reportName}
      ranAtLabel={ranAtLabel}
      summary={result.summary}
      columns={result.columns}
      rows={result.rows}
      chartLabel={`Chart (${result.chartType})`}
      chartRows={chartRows}
    />,
  ).toBlob();

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${sanitizeFilename(reportName)}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadReportXlsx(opts: { reportName: string; result: ReportResult }) {
  const { reportName, result } = opts;
  const wb = XLSX.utils.book_new();

  const ws1 = XLSX.utils.json_to_sheet(result.rows.length ? result.rows : [{}]);
  XLSX.utils.book_append_sheet(wb, ws1, "Data");

  const numericCols = result.columns.filter((c) => c.type === "number");
  const statsRows: Record<string, string | number>[] = [];
  for (const col of numericCols) {
    const vals = result.rows
      .map((r) => r[col.name])
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    if (vals.length === 0) {
      statsRows.push({ column: col.name, count: 0, min: "", max: "", avg: "" });
      continue;
    }
    const sum = vals.reduce((a, b) => a + b, 0);
    statsRows.push({
      column: col.name,
      count: vals.length,
      min: Math.min(...vals),
      max: Math.max(...vals),
      avg: Math.round((sum / vals.length) * 1000) / 1000,
    });
  }
  const ws2 = XLSX.utils.json_to_sheet(statsRows.length ? statsRows : [{ note: "No numeric columns" }]);
  XLSX.utils.book_append_sheet(wb, ws2, "Summary");

  XLSX.writeFile(wb, `${sanitizeFilename(reportName)}.xlsx`);
}
