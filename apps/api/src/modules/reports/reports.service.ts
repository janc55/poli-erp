import { Injectable } from '@nestjs/common';
import {
  AppointmentStatus,
  BillingStatus,
  LabOrderStatus,
  QueueStatus,
} from '@poli-erp/database';
import { PrismaService } from '../../shared/prisma/prisma.service';
import type { AuthUser } from '../../shared/decorators/current-user.decorator';
import { zonedDayBounds } from '../../shared/time/clinic-time';

@Injectable()
export class ReportsService {
  constructor(private prisma: PrismaService) {}

  async dashboard(clinicId: string, user?: AuthUser) {
    const timeZone = await this.getClinicTimezone(clinicId);
    const today = zonedDayBounds(new Date(), timeZone);
    const doctorId = user?.role === 'DOCTOR' ? user.id : undefined;
    const canSeeBilling = [
      'SUPER_ADMIN',
      'ADMIN',
      'RECEPTION',
      'ACCOUNTING',
    ].includes(user?.role ?? '');
    const canSeeFinancial = ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTING'].includes(
      user?.role ?? '',
    );

    const [
      appointmentsToday,
      patientsToday,
      waitingQueue,
      activeDoctors,
      statusRows,
      pendingLabOrders,
      newPatientsToday,
    ] = await Promise.all([
      this.prisma.appointment.count({
        where: {
          clinicId,
          ...(doctorId && { doctorId }),
          dateTime: { gte: today.start, lt: today.end },
        },
      }),
      this.prisma.appointment.count({
        where: {
          clinicId,
          ...(doctorId && { doctorId }),
          dateTime: { gte: today.start, lt: today.end },
          status: {
            in: [AppointmentStatus.COMPLETED, AppointmentStatus.IN_PROGRESS],
          },
        },
      }),
      this.prisma.queueEntry.count({
        where: {
          status: QueueStatus.WAITING,
          appointment: { clinicId, ...(doctorId && { doctorId }) },
        },
      }),
      this.prisma.user.count({
        where: {
          clinicId,
          isActive: true,
          role: { in: ['DOCTOR', 'NURSE'] },
        },
      }),
      this.prisma.appointment.groupBy({
        by: ['status'],
        where: {
          clinicId,
          ...(doctorId && { doctorId }),
          dateTime: { gte: today.start, lt: today.end },
        },
        _count: { _all: true },
      }),
      this.prisma.labOrder.count({
        where: {
          status: {
            in: [LabOrderStatus.REQUESTED, LabOrderStatus.IN_PROGRESS],
          },
          medicalRecord: { clinicId, ...(doctorId && { doctorId }) },
        },
      }),
      doctorId
        ? Promise.resolve(null)
        : this.prisma.patient.count({
            where: {
              clinicId,
              isActive: true,
              createdAt: { gte: today.start, lt: today.end },
            },
          }),
    ]);

    const appointmentsByStatus = {
      scheduled: 0,
      confirmed: 0,
      checkedIn: 0,
      inProgress: 0,
      completed: 0,
      cancelled: 0,
      noShow: 0,
    };
    for (const row of statusRows) {
      const count = row._count._all;
      switch (row.status) {
        case AppointmentStatus.SCHEDULED:
          appointmentsByStatus.scheduled = count;
          break;
        case AppointmentStatus.CONFIRMED:
          appointmentsByStatus.confirmed = count;
          break;
        case AppointmentStatus.CHECKED_IN:
          appointmentsByStatus.checkedIn = count;
          break;
        case AppointmentStatus.IN_PROGRESS:
          appointmentsByStatus.inProgress = count;
          break;
        case AppointmentStatus.COMPLETED:
          appointmentsByStatus.completed = count;
          break;
        case AppointmentStatus.CANCELLED:
          appointmentsByStatus.cancelled = count;
          break;
        case AppointmentStatus.NO_SHOW:
          appointmentsByStatus.noShow = count;
          break;
      }
    }

    let pendingBilling: number | null = null;
    let todayRevenue: number | null = null;
    if (canSeeBilling) {
      pendingBilling = await this.prisma.billing.count({
        where: { clinicId, status: BillingStatus.PENDING, isActive: true },
      });
    }
    if (canSeeFinancial) {
      const payments = await this.prisma.payment.aggregate({
        where: {
          billing: { clinicId },
          paidAt: { gte: today.start, lt: today.end },
        },
        _sum: { amount: true },
      });
      todayRevenue = Number(payments._sum.amount ?? 0);
    }

    return {
      success: true,
      data: {
        appointmentsToday,
        patientsToday,
        waitingQueue,
        pendingBilling,
        todayRevenue,
        activeDoctors,
        newPatientsToday,
        pendingLabOrders,
        appointmentsByStatus,
      },
    };
  }

  private async getClinicTimezone(clinicId: string) {
    const clinic = await this.prisma.clinic.findFirst({
      where: { id: clinicId },
      select: { timezone: true },
    });
    return clinic?.timezone || 'America/La_Paz';
  }

  async byDateRange(
    clinicId: string,
    start: Date,
    end: Date,
    groupBy: 'day' | 'week' | 'month' = 'day',
  ) {
    const appointments = await this.prisma.appointment.findMany({
      where: {
        clinicId,
        dateTime: { gte: start, lt: end },
      },
      select: {
        dateTime: true,
        status: true,
        doctor: { select: { id: true, firstName: true, lastName: true } },
        specialty: { select: { name: true } },
      },
    });

    const buckets = new Map<string, { total: number; completed: number; cancelled: number; noShow: number }>();
    for (const a of appointments) {
      const key = this.formatKey(a.dateTime, groupBy);
      const b = buckets.get(key) ?? { total: 0, completed: 0, cancelled: 0, noShow: 0 };
      b.total++;
      if (a.status === AppointmentStatus.COMPLETED) b.completed++;
      if (a.status === AppointmentStatus.CANCELLED) b.cancelled++;
      if (a.status === AppointmentStatus.NO_SHOW) b.noShow++;
      buckets.set(key, b);
    }

    return {
      success: true,
      data: Array.from(buckets, ([key, value]) => ({ key, ...value })),
    };
  }

  async doctorProductivity(clinicId: string, start?: Date, end?: Date) {
    const where = {
      clinicId,
      ...(start && end && { dateTime: { gte: start, lt: end } }),
    };

    // Una sola agregación por médico/estado; sin N+1.
    const statusCounts = await this.prisma.appointment.groupBy({
      by: ['doctorId', 'status'],
      where,
      _count: { _all: true },
    });

    const totals = new Map<string, number>();
    const completed = new Map<string, number>();
    for (const row of statusCounts) {
      totals.set(row.doctorId, (totals.get(row.doctorId) ?? 0) + row._count._all);
      if (row.status === AppointmentStatus.COMPLETED) {
        completed.set(
          row.doctorId,
          (completed.get(row.doctorId) ?? 0) + row._count._all,
        );
      }
    }

    const doctorIds = Array.from(totals.keys());
    const doctors = doctorIds.length
      ? await this.prisma.user.findMany({
          where: { id: { in: doctorIds } },
          select: { id: true, firstName: true, lastName: true },
        })
      : [];
    const doctorMap = new Map(doctors.map((doctor) => [doctor.id, doctor]));

    const enriched = doctorIds.map((doctorId) => {
      const doctor = doctorMap.get(doctorId);
      return {
        doctorId,
        doctorName: doctor ? `${doctor.firstName} ${doctor.lastName}` : '',
        total: totals.get(doctorId) ?? 0,
        completed: completed.get(doctorId) ?? 0,
      };
    });

    return { success: true, data: enriched.sort((a, b) => b.total - a.total) };
  }

  async financial(clinicId: string, start: Date, end: Date) {
    const [revenue, byMethod] = await Promise.all([
      this.prisma.payment.aggregate({
        where: {
          billing: { clinicId },
          paidAt: { gte: start, lt: end },
        },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.payment.groupBy({
        by: ['method'],
        where: {
          billing: { clinicId },
          paidAt: { gte: start, lt: end },
        },
        _sum: { amount: true },
        _count: { _all: true },
      }),
    ]);

    const pending = await this.prisma.billing.aggregate({
      where: {
        clinicId,
        isActive: true,
        status: { in: [BillingStatus.PENDING, BillingStatus.PARTIAL] },
        createdAt: { gte: start, lt: end },
      },
      _sum: { total: true },
      _count: { _all: true },
    });

    return {
      success: true,
      data: {
        totalRevenue: Number(revenue._sum.amount ?? 0),
        paymentCount: revenue._count._all,
        pendingAmount: Number(pending._sum.total ?? 0),
        pendingCount: pending._count._all,
        byMethod: byMethod.map((m) => ({
          method: m.method,
          total: Number(m._sum.amount ?? 0),
          count: m._count._all,
        })),
      },
    };
  }

  async clinical(clinicId: string, start: Date, end: Date) {
    const topDiagnoses = await this.prisma.medicalRecordDiagnosis.groupBy({
      by: ['cie10CodeId'],
      where: {
        medicalRecord: {
          clinicId,
          visitDate: { gte: start, lt: end },
          isActive: true,
        },
      },
      _count: { _all: true },
      orderBy: { _count: { cie10CodeId: 'desc' } },
      take: 20,
    });
    const codeIds = topDiagnoses.map((diagnosis) => diagnosis.cie10CodeId);
    const codes = codeIds.length
      ? await this.prisma.cie10Code.findMany({
          where: { id: { in: codeIds } },
          select: { id: true, code: true, description: true },
        })
      : [];
    const codeMap = new Map(codes.map((code) => [code.id, code]));

    const enriched = topDiagnoses.map((diagnosis) => {
      const code = codeMap.get(diagnosis.cie10CodeId);
      return {
        code: code?.code,
        description: code?.description,
        count: diagnosis._count._all,
      };
    });
    return { success: true, data: enriched };
  }

  async invoices(clinicId: string, query: { start?: Date; end?: Date }) {
    const where = {
      clinicId,
      isActive: true,
      ...(query.start && query.end && { createdAt: { gte: query.start, lt: query.end } }),
    };
    const data = await this.prisma.billing.findMany({
      where,
      include: {
        patient: { select: { firstName: true, lastName: true, dni: true } },
        items: true,
        payments: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return { success: true, data };
  }

  private formatKey(date: Date, groupBy: 'day' | 'week' | 'month'): string {
    const y = date.getFullYear();
    const m = (date.getMonth() + 1).toString().padStart(2, '0');
    const d = date.getDate().toString().padStart(2, '0');
    if (groupBy === 'day') return `${y}-${m}-${d}`;
    if (groupBy === 'month') return `${y}-${m}`;
    const week = Math.ceil(((date.getTime() - new Date(y, 0, 1).getTime()) / 86400000 + 1) / 7);
    return `${y}-W${week.toString().padStart(2, '0')}`;
  }
}
