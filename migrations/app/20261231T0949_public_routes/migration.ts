#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/23b31bd4d5cf9305aa87ebaad3ffccb635d12043f35e176c27a2e9ea6fbdc710/contract';
import startContract from '../../snapshots/23b31bd4d5cf9305aa87ebaad3ffccb635d12043f35e176c27a2e9ea6fbdc710/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/9c0db86e6473ba645a126a7f10fc5bed02323423e6802aab72c13c9377282f85/contract';
import endContract from '../../snapshots/9c0db86e6473ba645a126a7f10fc5bed02323423e6802aab72c13c9377282f85/contract.json' with { type: 'json' };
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
