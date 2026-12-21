import { Body, Controller, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ContactsService } from './contacts.service';
import { CreatePublicContactDto } from './dto/contact-message.dto';
import { Public } from '../../shared/decorators/auth.decorators';

@ApiTags('public-contact')
@Public()
@Controller('public/contact')
export class PublicContactController {
  constructor(private service: ContactsService) {}

  @Post()
  @Throttle({ default: { ttl: 600_000, limit: 5 } })
  create(@Body() dto: CreatePublicContactDto) {
    return this.service.createPublic(dto);
  }
}
