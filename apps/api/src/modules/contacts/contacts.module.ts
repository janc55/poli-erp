import { Module } from '@nestjs/common';
import { ContactsController } from './contacts.controller';
import { PublicContactController } from './public-contact.controller';
import { ContactsService } from './contacts.service';

@Module({
  controllers: [ContactsController, PublicContactController],
  providers: [ContactsService],
})
export class ContactsModule {}
