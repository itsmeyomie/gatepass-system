import { Injectable } from '@angular/core';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

export interface ExportColumn<T> {
  header: string;
  value: keyof T | ((row: T) => string | number);
}

export interface BrandedExportMeta {
  title: string;
  subtitle: string;
  dateRange?: string;
  crystalTemplate?: string;
  generatedBy?: string;
}

const LOGO_PATH = '/assets/dessra-logo.png';
const COMPANY_NAME = 'Dessra Ventures Limited';

@Injectable({ providedIn: 'root' })
export class ExportService {
  private readonly brandPurple: [number, number, number] = [124, 58, 237];
  private logoDataUrl: string | null = null;

  private cell<T>(row: T, col: ExportColumn<T>): string | number {
    const v = typeof col.value === 'function' ? col.value(row) : (row[col.value] as unknown);
    if (v instanceof Date) return v.toLocaleString();
    return (v ?? '') as string | number;
  }

  private async loadLogo(): Promise<string | null> {
    if (this.logoDataUrl) return this.logoDataUrl;
    try {
      const res = await fetch(LOGO_PATH);
      const blob = await res.blob();
      this.logoDataUrl = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.readAsDataURL(blob);
      });
      return this.logoDataUrl;
    } catch {
      return null;
    }
  }

  async exportToPdf<T>(
    meta: BrandedExportMeta,
    columns: ExportColumn<T>[],
    rows: T[],
    fileName: string,
  ): Promise<void> {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const logo = await this.loadLogo();

    doc.setFillColor(...this.brandPurple);
    doc.rect(0, 0, pageWidth, 72, 'F');

    if (logo) {
      doc.addImage(logo, 'PNG', 36, 12, 90, 48);
    }

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.text(COMPANY_NAME, logo ? 140 : 40, 28);
    doc.setFontSize(13);
    doc.text(meta.title, logo ? 140 : 40, 48);
    doc.setFontSize(9);
    doc.text('Dessra Smart Gate System', logo ? 140 : 40, 62);

    doc.setTextColor(60, 60, 60);
    doc.setFontSize(10);
    let y = 92;
    doc.text(meta.subtitle, 40, y);
    y += 14;
    if (meta.dateRange) {
      doc.text(`Period: ${meta.dateRange}`, 40, y);
      y += 14;
    }
    if (meta.crystalTemplate) {
      doc.text(`Crystal Report: ${meta.crystalTemplate}`, 40, y);
      y += 14;
    }
    doc.text(`Generated ${new Date().toLocaleString()}${meta.generatedBy ? ` · ${meta.generatedBy}` : ''}`, 40, y);

    autoTable(doc, {
      startY: y + 16,
      head: [columns.map((c) => c.header)],
      body: rows.map((r) => columns.map((c) => String(this.cell(r, c)))),
      headStyles: { fillColor: this.brandPurple, textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 244, 252] },
      styles: { fontSize: 9, cellPadding: 6 },
      margin: { left: 40, right: 40 },
      didDrawPage: (data) => {
        const footerY = doc.internal.pageSize.getHeight() - 20;
        doc.setFontSize(8);
        doc.setTextColor(120, 120, 120);
        doc.text(`${COMPANY_NAME} · ${meta.crystalTemplate ?? meta.title}`, 40, footerY);
        doc.text(`Page ${doc.getCurrentPageInfo().pageNumber}`, pageWidth - 60, footerY);
      },
    });

    doc.save(this.withExt(fileName, 'pdf'));
  }

  exportToExcel<T>(
    meta: BrandedExportMeta,
    sheetName: string,
    columns: ExportColumn<T>[],
    rows: T[],
    fileName: string,
  ): void {
    const headerRows: string[][] = [
      [COMPANY_NAME],
      ['Dessra Smart Gate System'],
      [meta.title],
      [meta.subtitle],
    ];
    if (meta.dateRange) headerRows.push([`Period: ${meta.dateRange}`]);
    if (meta.crystalTemplate) headerRows.push([`Crystal Report: ${meta.crystalTemplate}`]);
    headerRows.push([`Generated: ${new Date().toLocaleString()}`]);
    headerRows.push([]);

    const data = rows.map((r) => {
      const obj: Record<string, string | number> = {};
      for (const c of columns) obj[c.header] = this.cell(r, c);
      return obj;
    });

    const worksheet = XLSX.utils.aoa_to_sheet(headerRows);
    XLSX.utils.sheet_add_json(worksheet, data, { origin: -1, skipHeader: false });
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31) || 'Report');
    XLSX.writeFile(workbook, this.withExt(fileName, 'xlsx'));
  }

  private withExt(name: string, ext: string): string {
    return name.toLowerCase().endsWith(`.${ext}`) ? name : `${name}.${ext}`;
  }
}
