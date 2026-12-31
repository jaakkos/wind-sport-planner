#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/96ac76fd2953db04ae80f3908e9bc6c8800b0f38cd9e08e23bdb38c7a7692f1c/contract';
import endContract from '../../snapshots/96ac76fd2953db04ae80f3908e9bc6c8800b0f38cd9e08e23bdb38c7a7692f1c/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      // prisma7Schema reads `@db.Citext` but cannot declare the extension that provides it.
      this.createExtension({ extension: 'citext', schema: 'public' }),
      this.createNativeEnumType({
        schema: 'public',
        typeName: 'AreaLabelPreset',
        members: ['primary', 'lakes', 'coast', 'backup', 'other'],
      }),
      this.createNativeEnumType({
        schema: 'public',
        typeName: 'SessionSuitability',
        members: ['unsuitable', 'marginal', 'suitable', 'ideal'],
      }),
      this.createNativeEnumType({
        schema: 'public',
        typeName: 'Sport',
        members: ['kiteski', 'kitesurf'],
      }),
      this.createTable({
        schema: 'public',
        table: 'Account',
        columns: [
          col('access_token', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('expires_at', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id_token', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('provider', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('providerAccountId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('refresh_token', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('scope', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('session_state', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('token_type', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('type', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'PracticeArea',
        columns: [
          col('geojson', 'jsonb', { notNull: true, codecRef: { codecId: 'pg/jsonb@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('isPublic', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('labelPreset', '"AreaLabelPreset"', {
            notNull: true,
            default: lit('other'),
            codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'AreaLabelPreset' } },
          }),
          col('name', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('optimalWindFromDeg', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('sports', '"Sport"[]', {
            codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'Sport' }, many: true },
          }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('windSectors', 'jsonb', { codecRef: { codecId: 'pg/jsonb@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'SavedRoute',
        columns: [
          col('ascentM', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('distanceM', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('plan', 'jsonb', { notNull: true, codecRef: { codecId: 'pg/jsonb@1' } }),
          col('savedAt', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['userId', 'id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'Session',
        columns: [
          col('expires', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('sessionToken', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'SessionExperience',
        columns: [
          col('createdAt', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('gustMs', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('occurredAt', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('practiceAreaId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('sessionSuitability', '"SessionSuitability"', {
            notNull: true,
            codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'SessionSuitability' } },
          }),
          col('sport', '"Sport"', {
            notNull: true,
            codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'Sport' } },
          }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('weatherObservedAt', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('weatherProviderId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('windDirDeg', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('windSpeedMs', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'User',
        columns: [
          col('email', 'citext', { codecRef: { codecId: 'pg/citext@1' } }),
          col('emailVerified', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('image', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('name', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('rankingPreferences', 'jsonb', { codecRef: { codecId: 'pg/jsonb@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'VerificationToken',
        columns: [
          col('expires', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('identifier', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('token', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Account',
        index: 'Account_provider_providerAccountId_key',
        columns: ['provider', 'providerAccountId'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'Account',
        index: 'Account_userId_idx',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'PracticeArea',
        index: 'PracticeArea_userId_idx',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Session',
        index: 'Session_sessionToken_key',
        columns: ['sessionToken'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'SessionExperience',
        index: 'SessionExperience_userId_occurredAt_idx',
        columns: ['userId', 'occurredAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'SessionExperience',
        index: 'SessionExperience_userId_practiceAreaId_idx',
        columns: ['userId', 'practiceAreaId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'User',
        index: 'User_email_key',
        columns: ['email'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'VerificationToken',
        index: 'VerificationToken_identifier_token_key',
        columns: ['identifier', 'token'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'VerificationToken',
        index: 'VerificationToken_token_key',
        columns: ['token'],
        extras: { unique: true },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Account',
        foreignKey: {
          name: 'Account_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'PracticeArea',
        foreignKey: {
          name: 'PracticeArea_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'SavedRoute',
        foreignKey: {
          name: 'SavedRoute_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Session',
        foreignKey: {
          name: 'Session_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'SessionExperience',
        foreignKey: {
          name: 'SessionExperience_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'SessionExperience',
        foreignKey: {
          name: 'SessionExperience_practiceAreaId_fkey',
          columns: ['practiceAreaId'],
          references: { schema: 'public', table: 'PracticeArea', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
