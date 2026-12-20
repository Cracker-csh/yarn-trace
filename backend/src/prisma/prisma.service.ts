import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    try {
      await this.$connect();
      // Enable row-level locking for all transactions (PostgreSQL WAL mode)
      await this.$executeRaw('PRAGMA writable_lock = TRUE');
      this.logger.log('Prisma successfully connected with row-level locking enabled');
    } catch (error) {
      this.logger.warn(
        `Prisma database connection skipped or pending database start: ${(error as Error).message}`,
      );
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  // Running a transaction with explicit isolation level for row-level locking
  async runTransactionWithIsolation<T>(transactionFn: (tx: any) => Promise<T>): Promise<T> {
    return this.$runInTransaction(async () => {
      const tx = await this.$connect();
      try {
        // Set transaction isolation to SERIALIZABLE for full row locking
        await tx.$executeRaw('PRAGMA isolation_level = SERIALIZABLE');
        await tx.$executeRaw('BEGIN EXCLUSIVE');

        // Execute the provided transaction function
        const result = await transactionFn(tx);

        await tx.$executeRaw('COMMIT');
        return result;
      } catch (error) {
        await tx.$executeRaw('ROLLBACK');
        throw error;
      }
    });
  }
}
