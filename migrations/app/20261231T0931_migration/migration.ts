#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/23b31bd4d5cf9305aa87ebaad3ffccb635d12043f35e176c27a2e9ea6fbdc710/contract';
import endContract from '../../snapshots/23b31bd4d5cf9305aa87ebaad3ffccb635d12043f35e176c27a2e9ea6fbdc710/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/96ac76fd2953db04ae80f3908e9bc6c8800b0f38cd9e08e23bdb38c7a7692f1c/contract';
import startContract from '../../snapshots/96ac76fd2953db04ae80f3908e9bc6c8800b0f38cd9e08e23bdb38c7a7692f1c/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('basemap', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
