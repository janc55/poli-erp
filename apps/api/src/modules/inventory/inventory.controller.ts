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
import { InventoryService } from './inventory.service';
import {
  CreateBatchDto,
  CreateMovementDto,
  CreateProductDto,
  CreateSupplierDto,
  UpdateProductDto,
} from './dto/inventory.dto';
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
}
