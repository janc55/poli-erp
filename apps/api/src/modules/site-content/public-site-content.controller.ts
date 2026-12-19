import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../shared/decorators/auth.decorators';
import { SiteContentService } from './site-content.service';
import { PublicNewsQueryDto } from './dto/site-content.dto';

@ApiTags('public-site')
@Public()
@Controller('public')
export class PublicSiteContentController {
  constructor(private service: SiteContentService) {}

  @Get('news')
  news(@Query() query: PublicNewsQueryDto) {
    return this.service.publicNews(query);
  }

  @Get('news/:slug')
  newsDetail(@Param('slug') slug: string) {
    return this.service.publicNewsBySlug(slug);
  }

  @Get('promotions')
  promotions() {
    return this.service.publicPromotions();
  }
}
