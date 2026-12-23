import { Module, type MiddlewareConsumer, type NestModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './shared/prisma/prisma.module';
import { AuditModule } from './shared/audit/audit.module';
import { SequencesModule } from './shared/sequences/sequences.module';
import { PdfModule } from './shared/pdf/pdf.module';
import { StorageModule } from './shared/storage/storage.module';
import { AuthModule } from './modules/auth/auth.module';
import { ClinicModule } from './modules/clinic/clinic.module';
import { PatientsModule } from './modules/patients/patients.module';
import { AppointmentsModule } from './modules/appointments/appointments.module';
import { MedicalRecordsModule } from './modules/medical-records/medical-records.module';
import { BillingModule } from './modules/billing/billing.module';
import { UsersModule } from './modules/users/users.module';
import { RolesModule } from './modules/roles/roles.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { ReportsModule } from './modules/reports/reports.module';
import { QueueModule } from './modules/queue/queue.module';
import { SiteContentModule } from './modules/site-content/site-content.module';
import { PublicBookingModule } from './modules/public-booking/public-booking.module';
import { SpecialtiesModule } from './modules/specialties/specialties.module';
import { RoomsModule } from './modules/rooms/rooms.module';
import { HolidaysModule } from './modules/holidays/holidays.module';
import { Cie10Module } from './modules/cie10/cie10.module';
import { InsuranceModule } from './modules/insurance/insurance.module';
import { CashSessionsModule } from './modules/cash-sessions/cash-sessions.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { PrescriptionsModule } from './modules/prescriptions/prescriptions.module';
import { LabOrdersModule } from './modules/lab-orders/lab-orders.module';
import { ImagingOrdersModule } from './modules/imaging-orders/imaging-orders.module';
import { ServiceCatalogModule } from './modules/service-catalog/service-catalog.module';
import { ServiceOrdersModule } from './modules/service-orders/service-orders.module';
import { ReceiptsModule } from './modules/receipts/receipts.module';
import { AccountingModule } from './modules/accounting/accounting.module';
import { AuditLogModule } from './modules/audit/audit-log.module';
import { ContactsModule } from './modules/contacts/contacts.module';
import { HealthController } from './shared/health/health.controller';
import { GlobalExceptionFilter } from './shared/filters/global-exception.filter';
import { LoggingInterceptor } from './shared/interceptors/logging.interceptor';
import { RequestIdMiddleware } from './shared/middleware/request-id.middleware';
import { validateEnv } from './shared/config/env.validation';
import {
  JwtAuthGuard,
  PasswordChangeGuard,
  PermissionsGuard,
  RolesGuard,
} from './shared/guards/auth.guards';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnv,
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          ttl: (config.get('RATE_LIMIT_TTL', 60)) * 1000,
          limit: config.get('RATE_LIMIT_MAX', 100),
        },
      ],
    }),
    PrismaModule,
    AuditModule,
    SequencesModule,
    PdfModule,
    StorageModule,
    AuthModule,
    ClinicModule,
    SpecialtiesModule,
    RoomsModule,
    HolidaysModule,
    Cie10Module,
    InsuranceModule,
    PatientsModule,
    AppointmentsModule,
    QueueModule,
    MedicalRecordsModule,
    BillingModule,
    CashSessionsModule,
    DocumentsModule,
    PrescriptionsModule,
    LabOrdersModule,
    ImagingOrdersModule,
    ServiceCatalogModule,
    ServiceOrdersModule,
    ReceiptsModule,
    AccountingModule,
    AuditLogModule,
    UsersModule,
    RolesModule,
    NotificationsModule,
    InventoryModule,
    ReportsModule,
    SiteContentModule,
    ContactsModule,
    PublicBookingModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    // El orden importa: autenticar -> validar rol -> validar permiso.
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PasswordChangeGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PermissionsGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: LoggingInterceptor,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware).forRoutes('*');
  }
}
