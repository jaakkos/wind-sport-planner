#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/96ac76fd2953db04ae80f3908e9bc6c8800b0f38cd9e08e23bdb38c7a7692f1c/contract';
import startContract from '../../snapshots/96ac76fd2953db04ae80f3908e9bc6c8800b0f38cd9e08e23bdb38c7a7692f1c/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/c799ba375400984ae019b72e0a2fb95af197bf1713e6dc7c0aecff6b5bfd6ba1/contract';
import endContract from '../../snapshots/c799ba375400984ae019b72e0a2fb95af197bf1713e6dc7c0aecff6b5bfd6ba1/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'SavedRoute',
        column: col('publicId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.createIndex({
        schema: 'public',
        table: 'SavedRoute',
        index: 'SavedRoute_publicId_key',
        columns: ['publicId'],
        extras: { unique: true },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
