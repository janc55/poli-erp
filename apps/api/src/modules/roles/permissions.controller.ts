import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@poli-erp/database';
import { RolesService } from './roles.service';
import { Roles } from '../../shared/decorators/auth.decorators';

@ApiTags('permissions')
@ApiBearerAuth()
@Controller('permissions')
@Roles(Role.SUPER_ADMIN, Role.ADMIN)
export class PermissionsController {
  constructor(private service: RolesService) {}

  @Get()
  findAll() {
    return this.service.getPermissions();
  }
}
