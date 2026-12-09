import {
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@poli-erp/database';
import { RolesService } from './roles.service';
import { UpdateRolePermissionsDto } from './dto/update-role-permissions.dto';
import { CurrentUser, AuthUser } from '../../shared/decorators/current-user.decorator';
import { Roles } from '../../shared/decorators/auth.decorators';

@ApiTags('roles')
@ApiBearerAuth()
@Controller('roles')
@Roles(Role.SUPER_ADMIN, Role.ADMIN)
export class RolesController {
  constructor(private service: RolesService) {}

  @Get()
  findAll() {
    return this.service.findAll();
  }

  @Put(':role/permissions')
  @Roles(Role.SUPER_ADMIN)
  setPermissions(
    @CurrentUser() user: AuthUser,
    @Param('role', new ParseEnumPipe(Role)) role: Role,
    @Body() dto: UpdateRolePermissionsDto,
  ) {
    return this.service.setPermissions(role, dto.permissionCodes, user.id);
  }
}
