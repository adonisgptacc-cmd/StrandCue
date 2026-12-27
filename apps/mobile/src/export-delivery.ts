import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import type { ExportDownload } from './export-api';

export class ExportDeliveryError extends Error {
  constructor() {
    super('Export file could not be prepared or shared. Please try again.');
    this.name = 'ExportDeliveryError';
  }
}

// The server returns CSV as { files: { '<table>.csv': '<text>' } }. Every table
// goes into one text file under its own heading, so nothing is dropped.
function serializeCsvBundle(document: unknown): string {
  const files = (document as { files?: unknown } | null)?.files;
  const tables = typeof files === 'object' && files !== null ? Object.entries(files) : [];
  if (tables.length === 0) throw new ExportDeliveryError();
  return tables
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([name, text]) => {
      if (typeof text !== 'string') throw new ExportDeliveryError();
      return `=== ${name} ===\n${text}\n`;
    })
    .join('\n');
}

function serialize(download: ExportDownload): string {
  if (download.format === 'csv') return serializeCsvBundle(download.document);

  const contents = JSON.stringify(download.document, null, 2);
  if (contents === undefined) throw new ExportDeliveryError();
  return `${contents}\n`;
}

export async function shareExportDownload(download: ExportDownload): Promise<void> {
  let file: File | undefined;
  try {
    if (!await Sharing.isAvailableAsync()) throw new ExportDeliveryError();
    const extension = download.format === 'json' ? 'json' : 'csv.txt';
    file = new File(Paths.cache, `strandcue-export-${download.jobId}.${extension}`);
    file.write(serialize(download));
    await Sharing.shareAsync(file.uri, {
      dialogTitle: 'Save or share your StrandCue export',
      mimeType: download.format === 'json' ? 'application/json' : 'text/plain',
    });
  } catch (caught) {
    if (caught instanceof ExportDeliveryError) throw caught;
    throw new ExportDeliveryError();
  } finally {
    if (file) {
      try { file.delete(); } catch { /* The OS also clears its temporary cache. */ }
    }
  }
}
