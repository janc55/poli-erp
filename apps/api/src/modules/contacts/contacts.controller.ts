import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ContactsService } from './contacts.service';
import {
  ContactMessageQueryDto,
  UpdateContactMessageDto,
} from './dto/contact-message.dto';
import {
  CurrentUser,
  AuthUser,
} from '../../shared/decorators/current-user.decorator';
import { RequirePermissions } from '../../shared/decorators/auth.decorators';

@ApiTags('contacts')
@ApiBearerAuth()
@Controller('contacts')
export class ContactsController {
  constructor(private service: ContactsService) {}

  @Get()
  @RequirePermissions('contacts:read')
  findAll(
    @CurrentUser() user: AuthUser,
    @Query() query: ContactMessageQueryDto,
  ) {
    return this.service.findAll(user.clinicId, query);
  }

  @Get(':id')
  @RequirePermissions('contacts:read')
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.findOne(user.clinicId, id);
  }

  @Patch(':id')
  @RequirePermissions('contacts:write')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateContactMessageDto,
  ) {
    return this.service.update(user.clinicId, user.id, id, dto);
  }
}
