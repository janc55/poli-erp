import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ClinicService } from './clinic.service';
import { UpdateClinicSettingsDto } from './dto/clinic-settings.dto';
import { CurrentUser, AuthUser } from '../../shared/decorators/current-user.decorator';
import { RequirePermissions } from '../../shared/decorators/auth.decorators';

@ApiTags('clinic')
@ApiBearerAuth()
@Controller('clinic')
export class ClinicController {
  constructor(private service: ClinicService) {}

  @Get('settings')
  @RequirePermissions('clinic:read')
  getSettings(@CurrentUser() user: AuthUser) {
    return this.service.getSettings(user.clinicId);
  }

  @Put('settings')
  @RequirePermissions('clinic:write')
  updateSettings(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateClinicSettingsDto,
  ) {
    return this.service.updateSettings(user.clinicId, user.id, dto);
  }
}
