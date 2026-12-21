import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SiteContentService } from './site-content.service';
import {
  AdminNewsQueryDto,
  AdminPromotionQueryDto,
  CreateNewsDto,
  CreatePromotionDto,
  UpdateNewsDto,
  UpdatePromotionDto,
} from './dto/site-content.dto';
import {
  CurrentUser,
  AuthUser,
} from '../../shared/decorators/current-user.decorator';
import { RequirePermissions } from '../../shared/decorators/auth.decorators';

@ApiTags('site-content')
@ApiBearerAuth()
@Controller('site-content')
export class SiteContentController {
  constructor(private service: SiteContentService) {}

  @Get('news')
  @RequirePermissions('site-content:read')
  news(@CurrentUser() user: AuthUser, @Query() query: AdminNewsQueryDto) {
    return this.service.adminNews(user.clinicId, query);
  }

  @Get('news/:id')
  @RequirePermissions('site-content:read')
  newsOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.adminNewsOne(user.clinicId, id);
  }

  @Post('news')
  @RequirePermissions('site-content:write')
  createNews(@CurrentUser() user: AuthUser, @Body() dto: CreateNewsDto) {
    return this.service.createNews(user.clinicId, user.id, dto);
  }

  @Put('news/:id')
  @RequirePermissions('site-content:write')
  updateNews(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateNewsDto,
  ) {
    return this.service.updateNews(user.clinicId, user.id, id, dto);
  }

  @Delete('news/:id')
  @RequirePermissions('site-content:write')
  deleteNews(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.deleteNews(user.clinicId, user.id, id);
  }

  @Get('promotions')
  @RequirePermissions('site-content:read')
  promotions(
    @CurrentUser() user: AuthUser,
    @Query() query: AdminPromotionQueryDto,
  ) {
    return this.service.adminPromotions(user.clinicId, query);
  }

  @Get('promotions/:id')
  @RequirePermissions('site-content:read')
  promotionOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.adminPromotionOne(user.clinicId, id);
  }

  @Post('promotions')
  @RequirePermissions('site-content:write')
  createPromotion(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreatePromotionDto,
  ) {
    return this.service.createPromotion(user.clinicId, user.id, dto);
  }

  @Put('promotions/:id')
  @RequirePermissions('site-content:write')
  updatePromotion(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdatePromotionDto,
  ) {
    return this.service.updatePromotion(user.clinicId, user.id, id, dto);
  }

  @Delete('promotions/:id')
  @RequirePermissions('site-content:write')
  deletePromotion(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.deletePromotion(user.clinicId, user.id, id);
  }
}
