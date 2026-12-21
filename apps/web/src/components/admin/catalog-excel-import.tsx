'use client';

import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  AlertTriangle,
  Upload,
} from 'lucide-react';
import { downloadFile } from '@/lib/api/client';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';

export interface CatalogImportSummary {
  totalRows: number;
  created: number;
  updated: number;
  failed: number;
  errors: Array<{ row: number; name: string; message: string }>;
}

interface CatalogExcelImportProps {
  title: string;
  templatePath: string;
  templateFilename: string;
  columns: string[];
  notes: string[];
  importFile: (formData: FormData) => Promise<{ data?: unknown }>;
  onImported: () => void | Promise<void>;
}

export function CatalogExcelImport({
  title,
  templatePath,
  templateFilename,
  columns,
  notes,
  importFile,
  onImported,
}: CatalogExcelImportProps) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<CatalogImportSummary | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function close() {
    setOpen(false);
    setFile(null);
    setError('');
    setResult(null);
  }

  async function submit() {
    setError('');
    if (!file) {
      setError('Selecciona un archivo Excel (.xlsx).');
      return;
    }
    setImporting(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const response = await importFile(formData);
      const summary = (response.data ?? null) as CatalogImportSummary | null;
      if (!summary) {
        throw new Error('La respuesta de importación no contiene resultados.');
      }
      setResult(summary);
      if (summary.created + summary.updated > 0) {
        await onImported();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo importar el archivo',
      );
    } finally {
      setImporting(false);
    }
  }

  function resetForAnother() {
    setFile(null);
    setResult(null);
    setError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        onClick={() => {
          setOpen(true);
          setError('');
          setResult(null);
        }}
      >
        <Upload className="h-4 w-4" /> Importar Excel
      </Button>

      <Modal open={open} onClose={close} title={title} size="lg">
        {!result ? (
          <div className="space-y-4">
            {error ? <Alert tone="error">{error}</Alert> : null}

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
              <p className="font-medium text-slate-800">
                Formato esperado (.xlsx)
              </p>
              <p className="mt-1">
                Columnas: <span className="font-medium">{columns.join(', ')}</span>
              </p>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-xs">
                {notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="mt-3"
                onClick={() => void downloadFile(templatePath, templateFilename)}
              >
                <Download className="h-4 w-4" /> Descargar plantilla
              </Button>
            </div>

            <div>
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Archivo Excel
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(event) => {
                  setFile(event.target.files?.[0] ?? null);
                  setError('');
                }}
                className="block w-full cursor-pointer rounded-lg border border-slate-300 bg-white text-sm text-slate-700 file:mr-3 file:border-0 file:border-r file:border-slate-200 file:bg-slate-50 file:px-3 file:py-2.5 file:text-sm file:font-medium file:text-slate-700 hover:file:bg-slate-100"
              />
              <p className="mt-1 text-xs text-slate-500">
                Tamaño máximo: 5 MB. Se procesan las filas con datos; las filas
                de ejemplo que empiezan con “EJEMPLO:” se ignoran.
              </p>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
              <Button
                type="button"
                variant="secondary"
                onClick={close}
                disabled={importing}
              >
                Cancelar
              </Button>
              <Button type="button" onClick={() => void submit()} disabled={importing}>
                {importing ? (
                  'Importando…'
                ) : (
                  <>
                    <FileSpreadsheet className="h-4 w-4" /> Importar archivo
                  </>
                )}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-lg border border-green-200 bg-green-50 p-4">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-600" />
              <div className="text-sm text-green-800">
                <p className="font-semibold">Importación finalizada</p>
                <p className="mt-1">
                  {result.totalRows} fila(s) procesada(s): {result.created}{' '}
                  creada(s), {result.updated} actualizada(s), {result.failed} con
                  error.
                </p>
              </div>
            </div>

            {result.errors.length > 0 ? (
              <div>
                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <AlertTriangle className="h-4 w-4 text-amber-600" /> Filas con
                  error
                </h3>
                <div className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Fila</th>
                        <th className="px-3 py-2">Nombre</th>
                        <th className="px-3 py-2">Error</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {result.errors.map((item, index) => (
                        <tr key={`${item.row}-${index}`}>
                          <td className="px-3 py-2 tabular-nums text-slate-500">
                            {item.row}
                          </td>
                          <td className="px-3 py-2 text-slate-700">
                            {item.name}
                          </td>
                          <td className="px-3 py-2 text-red-700">
                            {item.message}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
              <Button type="button" variant="secondary" onClick={resetForAnother}>
                Importar otro archivo
              </Button>
              <Button type="button" onClick={close}>
                Cerrar
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
