import { Module } from '@nestjs/common';
import { SiteContentController } from './site-content.controller';
import { PublicSiteContentController } from './public-site-content.controller';
import { SiteContentService } from './site-content.service';

@Module({
  controllers: [PublicSiteContentController, SiteContentController],
  providers: [SiteContentService],
  exports: [SiteContentService],
})
export class SiteContentModule {}
