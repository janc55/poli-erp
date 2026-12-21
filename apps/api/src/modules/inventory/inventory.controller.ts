import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  CreateBatchDto,
  CreateMovementDto,
  CreateProductDto,
  CreateSupplierDto,
  UpdateProductDto,
} from './dto/inventory.dto';
import { InventoryService } from './inventory.service';
import {
  CreatePurchaseOrderDto,
  PurchaseOrderQueryDto,
  ReceivePurchaseOrderDto,
} from './dto/purchase-orders.dto';
import {
  CreateInventoryCountDto,
  UpdateInventoryCountDto,
} from './dto/inventory-counts.dto';
import { PaginationQueryDto } from '../../shared/dto/pagination.dto';
import { sendExcelFile } from '../../shared/excel/excel-import';
import { CurrentUser, AuthUser } from '../../shared/decorators/current-user.decorator';
import { RequirePermissions } from '../../shared/decorators/auth.decorators';

@ApiTags('inventory')
@ApiBearerAuth()
@Controller('inventory')
export class InventoryController {
  constructor(private service: InventoryService) {}

  // Products
  @Get('products')
  @RequirePermissions('inventory:read')
  findAllProducts(@CurrentUser() user: AuthUser, @Query() query: PaginationQueryDto) {
    return this.service.findAllProducts(user.clinicId, query);
  }

  @Get('products/low-stock')
  @RequirePermissions('inventory:read')
  lowStock(@CurrentUser() user: AuthUser) {
    return this.service.lowStock(user.clinicId);
  }

  @Get('products/expiring')
  @RequirePermissions('inventory:read')
  expiring(@CurrentUser() user: AuthUser, @Query('days') days?: string) {
    return this.service.expiringSoon(user.clinicId, days ? parseInt(days, 10) : 30);
  }

  @Get('products/export')
  @RequirePermissions('inventory:read')
  async exportInventory(
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ): Promise<void> {
    const result = await this.service.exportInventory(user.clinicId, user.id);
    sendExcelFile(res, result.buffer, result.filename);
  }

  @Get('products/import-template')
  @RequirePermissions('inventory:write')
  async importTemplate(
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ): Promise<void> {
    void user;
    const buffer = await this.service.inventoryProductImportTemplate();
    sendExcelFile(res, buffer, 'plantilla-productos-inventario.xlsx');
  }

  @Post('products/import')
  @RequirePermissions('inventory:write')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  importProducts(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.service.importProducts(user.clinicId, user.id, file);
  }

  @Get('products/:id')
  @RequirePermissions('inventory:read')
  findProduct(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.findProduct(user.clinicId, id);
  }

  @Post('products')
  @RequirePermissions('inventory:write')
  createProduct(@CurrentUser() user: AuthUser, @Body() dto: CreateProductDto) {
    return this.service.createProduct(user.clinicId, user.id, dto);
  }

  @Put('products/:id')
  @RequirePermissions('inventory:write')
  updateProduct(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.service.updateProduct(user.clinicId, user.id, id, dto);
  }

  @Patch('products/:id/deactivate')
  @RequirePermissions('inventory:write')
  deactivateProduct(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.deactivateProduct(user.clinicId, user.id, id);
  }

  // Batches
  @Post('batches')
  @RequirePermissions('inventory:write')
  createBatch(@CurrentUser() user: AuthUser, @Body() dto: CreateBatchDto) {
    return this.service.createBatch(user.clinicId, user.id, dto);
  }

  // Movements
  @Post('movements')
  @RequirePermissions('inventory:write')
  createMovement(@CurrentUser() user: AuthUser, @Body() dto: CreateMovementDto) {
    return this.service.createMovement(user.clinicId, user.id, dto);
  }

  @Get('movements/product/:productId')
  @RequirePermissions('inventory:read')
  listMovements(@CurrentUser() user: AuthUser, @Param('productId') productId: string) {
    return this.service.listMovements(user.clinicId, productId);
  }

  // Suppliers
  @Get('suppliers')
  @RequirePermissions('inventory:read')
  listSuppliers(@CurrentUser() user: AuthUser) {
    return this.service.listSuppliers(user.clinicId);
  }

  @Get('suppliers/import-template')
  @RequirePermissions('inventory:write')
  async supplierImportTemplate(
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ): Promise<void> {
    void user;
    const buffer = await this.service.inventorySupplierImportTemplate();
    sendExcelFile(res, buffer, 'plantilla-proveedores.xlsx');
  }

  @Post('suppliers/import')
  @RequirePermissions('inventory:write')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  importSuppliers(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.service.importSuppliers(user.clinicId, user.id, file);
  }

  @Post('suppliers')
  @RequirePermissions('inventory:write')
  createSupplier(@CurrentUser() user: AuthUser, @Body() dto: CreateSupplierDto) {
    return this.service.createSupplier(user.clinicId, user.id, dto);
  }

  // Purchase orders
  @Get('purchase-orders')
  @RequirePermissions('inventory:read')
  listPurchaseOrders(
    @CurrentUser() user: AuthUser,
    @Query() query: PurchaseOrderQueryDto,
  ) {
    return this.service.listPurchaseOrders(user.clinicId, query);
  }

  @Get('purchase-orders/:id')
  @RequirePermissions('inventory:read')
  findPurchaseOrder(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.findPurchaseOrder(user.clinicId, id);
  }

  @Post('purchase-orders')
  @RequirePermissions('inventory:write')
  createPurchaseOrder(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreatePurchaseOrderDto,
  ) {
    return this.service.createPurchaseOrder(user.clinicId, user.id, dto);
  }

  @Post('purchase-orders/:id/order')
  @RequirePermissions('inventory:write')
  placePurchaseOrder(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.placePurchaseOrder(user.clinicId, user.id, id);
  }

  @Post('purchase-orders/:id/receive')
  @RequirePermissions('inventory:write')
  receivePurchaseOrder(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ReceivePurchaseOrderDto,
  ) {
    return this.service.receivePurchaseOrder(user.clinicId, user.id, id, dto);
  }

  @Post('purchase-orders/:id/cancel')
  @RequirePermissions('inventory:write')
  cancelPurchaseOrder(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.cancelPurchaseOrder(user.clinicId, user.id, id);
  }

  // Physical inventory counts
  @Get('counts')
  @RequirePermissions('inventory:read')
  listInventoryCounts(
    @CurrentUser() user: AuthUser,
    @Query() query: PaginationQueryDto,
  ) {
    return this.service.listInventoryCounts(user.clinicId, query);
  }

  @Get('counts/:id')
  @RequirePermissions('inventory:read')
  findInventoryCount(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.findInventoryCount(user.clinicId, id);
  }

  @Post('counts')
  @RequirePermissions('inventory:write')
  createInventoryCount(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateInventoryCountDto,
  ) {
    return this.service.createInventoryCount(user.clinicId, user.id, dto);
  }

  @Put('counts/:id')
  @RequirePermissions('inventory:write')
  updateInventoryCount(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateInventoryCountDto,
  ) {
    return this.service.updateInventoryCount(user.clinicId, user.id, id, dto);
  }

  @Post('counts/:id/apply')
  @RequirePermissions('inventory:write')
  applyInventoryCount(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.applyInventoryCount(user.clinicId, user.id, id);
  }

  @Post('counts/:id/cancel')
  @RequirePermissions('inventory:write')
  cancelInventoryCount(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.cancelInventoryCount(user.clinicId, user.id, id);
  }
}
