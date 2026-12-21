import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../shared/decorators/auth.decorators';
import { PublicBookingService } from './public-booking.service';
import {
  CreatePublicBookingDto,
  PublicAvailabilityQueryDto,
  PublicDoctorsQueryDto,
} from './dto/public-booking.dto';

@ApiTags('public-booking')
@Public()
@Controller('public/booking')
export class PublicBookingController {
  constructor(private service: PublicBookingService) {}

  @Get('specialties')
  specialties() {
    return this.service.specialties();
  }

  @Get('doctors')
  doctors(@Query() query: PublicDoctorsQueryDto) {
    return this.service.doctors(query.specialtyId);
  }

  @Get('availability')
  availability(@Query() query: PublicAvailabilityQueryDto) {
    return this.service.availability(query);
  }

  @Post('appointments')
  @Throttle({ default: { ttl: 600_000, limit: 6 } })
  book(@Body() dto: CreatePublicBookingDto) {
    return this.service.book(dto);
  }
}
