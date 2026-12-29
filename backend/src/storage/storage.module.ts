import { Module, OnModuleInit } from '@nestjs/common';

import { SupabaseStorageService } from './supabase-storage.service';

@Module({
  providers: [SupabaseStorageService],
  exports: [SupabaseStorageService],
})
export class StorageModule implements OnModuleInit {
  constructor(private readonly storageService: SupabaseStorageService) {}

  onModuleInit(): void {
    this.storageService.logConfiguration();
  }
}
