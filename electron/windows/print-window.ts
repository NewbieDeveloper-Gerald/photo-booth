import { BrowserWindow } from 'electron';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  buildImagePrintDocument, buildTestPrintDocument, paperSizeMicrons, printSheet, resolveProfileDetails,
  type PrintDocumentOptions, type PrinterProfile,
} from '../../src/features/printing/node.js';

export type { PrintDocumentOptions };

const PRINT_TIMEOUT_MS = 60_000;

/** Builds the silent-print document: one image, exact page size, no margins, no scaling. */
export async function buildPrintDocument(imagePath: string, options: PrintDocumentOptions): Promise<string> {
  const bytes = await fs.readFile(imagePath);
  return buildImagePrintDocument(`data:image/jpeg;base64,${bytes.toString('base64')}`, options);
}

/** Sends an HTML document to a named Windows printer through a hidden window. */
export function printHtml(html: string, printerName: string, options: PrintDocumentOptions): Promise<{ success: boolean; error?: string }> {
  const printWindow = new BrowserWindow({
    show: false,
    width: 600,
    height: 900,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  return (async () => {
    // Load from a temp HTML file rather than a data: URL so large 300 DPI JPEGs never hit Chromium's 2 MB URL cap.
    const tempFile = path.join(os.tmpdir(), `boothwright-print-${randomUUID()}.html`);
    try {
      await fs.writeFile(tempFile, html, 'utf8');
      await printWindow.loadFile(tempFile);
      await printWindow.webContents.executeJavaScript('document.querySelector("img")?.decode?.() ?? Promise.resolve()');
      return await new Promise<{ success: boolean; error?: string }>((resolve) => {
        let settled = false;
        const finish = (result: { success: boolean; error?: string }): void => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(result);
        };
        const timer = setTimeout(() => finish({ success: false, error: 'The printer timed out while starting the print job.' }), PRINT_TIMEOUT_MS);
        printWindow.once('closed', () => finish({ success: false, error: 'The print window closed before the job finished.' }));
        printWindow.webContents.once('render-process-gone', () => finish({ success: false, error: 'The print renderer stopped unexpectedly.' }));
        printWindow.webContents.print({
          silent: true,
          deviceName: printerName,
          printBackground: true,
          pageSize: { width: options.widthMicrons, height: options.heightMicrons },
          margins: { marginType: 'none' },
          scaleFactor: 100,
          landscape: options.widthMicrons > options.heightMicrons,
        }, (success, failureReason) => finish(success ? { success: true } : { success: false, error: failureReason || 'The printer rejected the job.' }));
      });
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Could not send the print job.' };
    } finally {
      if (!printWindow.isDestroyed()) printWindow.destroy();
      await fs.unlink(tempFile).catch(() => undefined);
    }
  })();
}

/**
 * Prints the profile's test sheet (F25): the sheet carries the settings being tested, so the
 * operator can check margins, grey ramp, colour patches and hairlines on the real printer.
 */
export async function printTestSheet(profile: PrinterProfile, printerName: string): Promise<{ success: boolean; error?: string }> {
  const resolved = resolveProfileDetails(profile);
  const size = resolved ? printSheet(resolved) : paperSizeMicrons({ id: 'fallback', label: '4 × 6 in', widthMm: 101.6, heightMm: 152.4 });
  return printHtml(buildTestPrintDocument(profile), printerName, size);
}
