import { Module } from '@nestjs/common';
import { ServiceOrdersModule } from '../service-orders/service-orders.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { InventoryModule } from '../inventory/inventory.module';
import { ImagingOrdersController } from './imaging-orders.controller';
import { ImagingOrdersService } from './imaging-orders.service';

@Module({
  imports: [ServiceOrdersModule, NotificationsModule, InventoryModule],
  controllers: [ImagingOrdersController],
  providers: [ImagingOrdersService],
  exports: [ImagingOrdersService],
})
export class ImagingOrdersModule {}
