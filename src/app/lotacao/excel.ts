import type { CellObject, Row } from 'write-excel-file/browser';

export type ExcelValue = string | number | { percentage: number };
export type ExcelTable = { name: string; headers: string[]; rows: ExcelValue[][] };

export const excelPercent = (count: number, total: number): ExcelValue =>
  total ? { percentage: count / total } : '—';

function cell(value: ExcelValue, index: number): CellObject {
  const style = { backgroundColor: index % 2 ? '#EDF4F7' : '#FFFFFF', textColor: '#152639' };
  if (typeof value === 'number') return { ...style, type: Number, value };
  if (typeof value === 'object') return { ...style, type: Number, value: value.percentage, format: '0.0%' };
  // Explicit text keeps leading zeroes and prevents a name from being interpreted as a formula.
  return { ...style, type: String, value, wrap: true };
}

export function excelSheet({ name, headers, rows }: ExcelTable) {
  const header: Row = headers.map((value) => ({
    value,
    type: String,
    backgroundColor: '#192D41',
    textColor: '#FFFFFF',
    fontWeight: 'bold',
    alignVertical: 'center',
    height: 25,
  }));
  const widths = headers.map((title) => Math.max(12, title.length + 6));
  const data = rows.map((row, i) =>
    row.map((value, j) => {
      if (typeof value === 'string') widths[j] = Math.max(widths[j], Math.min(58, value.length + 3));
      return cell(value, i);
    }),
  );
  return {
    sheet: name,
    data: [header, ...data],
    columns: widths.map((width) => ({ width })),
    stickyRowsCount: 1,
    autoFilter: {
      from: { row: 1, column: 1 },
      to: { row: data.length + 1, column: headers.length },
    },
  };
}
