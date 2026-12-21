import { Injectable } from '@nestjs/common';
import { ReportsService } from './reports.service';
import { AuditService } from '../../shared/audit/audit.service';
import type { AuthUser } from '../../shared/decorators/current-user.decorator';
import {
  buildExcelWorkbook,
  excelDateTime,
  type ExcelExportSheet,
} from '../../shared/excel/excel-export';
import { ExportOperationalReportDto } from './dto/reports-export.dto';

export interface ReportExportResult {
  buffer: Buffer;
  filename: string;
  contentType: string;
}

const XLSX_CONTENT_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const STATUS_LABELS: Record<string, string> = {
  SCHEDULED: 'Programada',
  CONFIRMED: 'Confirmada',
  CHECKED_IN: 'En sala',
  IN_PROGRESS: 'En atención',
  COMPLETED: 'Completada',
  CANCELLED: 'Cancelada',
  NO_SHOW: 'No asistió',
};

@Injectable()
export class ReportsExportService {
  constructor(
    private reports: ReportsService,
    private audit: AuditService,
  ) {}

  async export(
    clinicId: string,
    query: ExportOperationalReportDto,
    user: AuthUser,
  ): Promise<ReportExportResult> {
    const end = query.end ? new Date(query.end) : new Date();
    const start = query.start
      ? new Date(query.start)
      : new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);
    let sheets: ExcelExportSheet[];

    switch (query.type) {
      case 'appointments-by-date': {
        const result = await this.reports.byDateRange(
          clinicId,
          start,
          end,
          query.groupBy ?? 'day',
        );
        sheets = [
          {
            name: 'Citas por período',
            columns: [
              { header: 'Período', width: 18 },
              { header: 'Total', width: 12 },
              { header: 'Completadas', width: 14 },
              { header: 'Canceladas', width: 14 },
              { header: 'No asistió', width: 14 },
            ],
            rows: result.data.map((row) => [
              row.key,
              row.total,
              row.completed,
              row.cancelled,
              row.noShow,
            ]),
          },
        ];
        break;
      }
      case 'doctor-productivity': {
        const result = await this.reports.doctorProductivity(
          clinicId,
          query.start || query.end ? start : undefined,
          query.start || query.end ? end : undefined,
        );
        sheets = [
          {
            name: 'Productividad médica',
            columns: [
              { header: 'Médico', width: 34 },
              { header: 'Total citas', width: 14 },
              { header: 'Completadas', width: 14 },
              { header: '% completadas', width: 16 },
            ],
            rows: result.data.map((row) => [
              row.doctorName || row.doctorId,
              row.total,
              row.completed,
              row.total > 0
                ? Number(((row.completed / row.total) * 100).toFixed(1))
                : 0,
            ]),
          },
        ];
        break;
      }
      case 'financial': {
        const result = await this.reports.financial(clinicId, start, end);
        const data = result.data;
        sheets = [
          {
            name: 'Resumen financiero',
            columns: [
              { header: 'Concepto', width: 32 },
              { header: 'Valor', width: 18 },
            ],
            rows: [
              ['Ingresos cobrados (Bs)', data.totalRevenue],
              ['Cantidad de pagos', data.paymentCount],
              ['Pendiente de cobro (Bs)', data.pendingAmount],
              ['Cantidad de facturas pendientes', data.pendingCount],
            ],
          },
          {
            name: 'Por método de pago',
            columns: [
              { header: 'Método', width: 22 },
              { header: 'Cantidad', width: 14 },
              { header: 'Total (Bs)', width: 18 },
            ],
            rows: data.byMethod.map((item) => [
              item.method,
              item.count,
              item.total,
            ]),
          },
        ];
        break;
      }
      case 'clinical': {
        const result = await this.reports.clinical(clinicId, start, end);
        sheets = [
          {
            name: 'Diagnósticos',
            columns: [
              { header: 'CIE-10', width: 14 },
              { header: 'Descripción', width: 56 },
              { header: 'Atenciones', width: 14 },
            ],
            rows: result.data.map((row) => [
              row.code ?? '',
              row.description ?? '',
              row.count,
            ]),
          },
        ];
        break;
      }
      case 'laboratory': {
        const result = await this.reports.laboratory(
          clinicId,
          start,
          end,
          user,
        );
        const data = result.data;
        sheets = [
          {
            name: 'Resumen laboratorio',
            columns: [
              { header: 'Indicador', width: 34 },
              { header: 'Valor', width: 18 },
            ],
            rows: [
              ['Órdenes', data.totalOrders],
              ['Exámenes', data.totalExams],
              ['Exámenes validados', data.validatedExams],
              ['Solicitadas', data.byStatus.requested],
              ['En proceso', data.byStatus.inProgress],
              ['Completadas', data.byStatus.completed],
              ['Canceladas', data.byStatus.cancelled],
              [
                'Tiempo promedio de respuesta (h)',
                data.avgTurnaroundHours ?? '',
              ],
              ...(data.financial
                ? [
                    ['Facturado (Bs)', data.financial.billedAmount],
                    ['Cobrado (Bs)', data.financial.collectedRevenue],
                  ]
                : []),
            ],
          },
          {
            name: 'Por examen',
            columns: [
              { header: 'Código', width: 14 },
              { header: 'Examen', width: 40 },
              { header: 'Cantidad', width: 12 },
              { header: 'Validados', width: 12 },
            ],
            rows: data.byExam.map((item) => [
              item.code,
              item.name,
              item.count,
              item.validated,
            ]),
          },
        ];
        break;
      }
      case 'imaging': {
        const result = await this.reports.imaging(clinicId, start, end, user);
        const data = result.data;
        sheets = [
          {
            name: 'Resumen imagenología',
            columns: [
              { header: 'Indicador', width: 34 },
              { header: 'Valor', width: 18 },
            ],
            rows: [
              ['Órdenes', data.totalOrders],
              ['Estudios', data.totalStudies],
              ['Estudios validados', data.validatedStudies],
              ['Solicitadas', data.byStatus.requested],
              ['En proceso', data.byStatus.inProgress],
              ['Completadas', data.byStatus.completed],
              ['Canceladas', data.byStatus.cancelled],
              [
                'Tiempo promedio de respuesta (h)',
                data.avgTurnaroundHours ?? '',
              ],
              ...(data.financial
                ? [
                    ['Facturado (Bs)', data.financial.billedAmount],
                    ['Cobrado (Bs)', data.financial.collectedRevenue],
                  ]
                : []),
            ],
          },
          {
            name: 'Por estudio',
            columns: [
              { header: 'Código', width: 14 },
              { header: 'Estudio', width: 40 },
              { header: 'Modalidad', width: 16 },
              { header: 'Cantidad', width: 12 },
              { header: 'Validados', width: 12 },
            ],
            rows: data.byStudy.map((item) => [
              item.code,
              item.name,
              item.modality,
              item.count,
              item.validated,
            ]),
          },
        ];
        break;
      }
      case 'invoices': {
        const result = await this.reports.invoices(clinicId, { start, end });
        sheets = [
          {
            name: 'Facturación',
            columns: [
              { header: 'Número', width: 18 },
              { header: 'Fecha', width: 18 },
              { header: 'Paciente', width: 30 },
              { header: 'DNI', width: 14 },
              { header: 'Subtotal', width: 14 },
              { header: 'Descuento', width: 14 },
              { header: 'Total', width: 14 },
              { header: 'Estado', width: 14 },
              { header: 'Ítems', width: 10 },
              { header: 'Pagado', width: 14 },
            ],
            rows: result.data.map((invoice) => [
              invoice.invoiceNumber,
              excelDateTime(invoice.createdAt),
              `${invoice.patient.firstName} ${invoice.patient.lastName}`.trim(),
              invoice.patient.dni ?? '',
              Number(invoice.subtotal),
              Number(invoice.discount),
              Number(invoice.total),
              STATUS_LABELS[invoice.status] ?? invoice.status,
              invoice.items.length,
              invoice.payments.reduce(
                (sum, payment) => sum + Number(payment.amount),
                0,
              ),
            ]),
          },
        ];
        break;
      }
      default:
        sheets = [];
    }

    const buffer = await buildExcelWorkbook(sheets);
    await this.audit.log({
      userId: user.id,
      action: 'EXPORT',
      entity: 'Report',
      entityId: query.type,
      newData: {
        format: 'xlsx',
        start: query.start ?? null,
        end: query.end ?? null,
        groupBy: query.groupBy ?? null,
      },
    });
    const stamp = new Date().toISOString().slice(0, 10);
    return {
      buffer,
      filename: `reporte-${query.type}-${stamp}.xlsx`,
      contentType: XLSX_CONTENT_TYPE,
    };
  }
}
