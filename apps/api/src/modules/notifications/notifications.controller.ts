import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';
import { NotificationQueryDto } from './dto/notification-query.dto';
import { CurrentUser, AuthUser } from '../../shared/decorators/current-user.decorator';
import { RequirePermissions } from '../../shared/decorators/auth.decorators';

@ApiTags('notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private service: NotificationsService) {}

  @Get()
  @RequirePermissions('appointments:read')
  findAll(
    @CurrentUser() user: AuthUser,
    @Query() query: NotificationQueryDto,
  ) {
    return this.service.list(user.clinicId, query);
  }

  @Post(':id/retry')
  @RequirePermissions('appointments:write')
  retry(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.retry(user.clinicId, id);
  }

  @Post('appointments/:appointmentId/confirmation')
  @RequirePermissions('appointments:write')
  resendConfirmation(
    @CurrentUser() user: AuthUser,
    @Param('appointmentId') appointmentId: string,
  ) {
    return this.service.resendConfirmation(user.clinicId, appointmentId);
  }
}
