import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuditLogService } from './audit-log.service';
import { AuditQueryDto } from './dto/audit-query.dto';
import { CurrentUser, type AuthUser } from '../../shared/decorators/current-user.decorator';
import { RequirePermissions } from '../../shared/decorators/auth.decorators';

@ApiTags('audit')
@ApiBearerAuth()
@Controller('audit')
export class AuditLogController {
  constructor(private service: AuditLogService) {}

  @Get()
  @RequirePermissions('audit:read')
  findAll(@CurrentUser() user: AuthUser, @Query() query: AuditQueryDto) {
    return this.service.findAll(user.clinicId, query);
  }
}
