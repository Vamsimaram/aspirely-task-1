import { describe, expect, it } from 'vitest';

import { buildDatabaseUrl, loadEnv, parseCorsOrigin } from '../src/env.js';

describe('loadEnv', () => {
  it('applies documented defaults when nothing is set', () => {
    const env = loadEnv({});

    expect(env.NODE_ENV).toBe('development');
    expect(env.APP_PORT).toBe(3000);
    expect(env.DATABASE_POOL_MAX).toBe(10);
  });

  it('coerces numeric variables, which always arrive as strings', () => {
    const env = loadEnv({ APP_PORT: '8080', DATABASE_POOL_MAX: '25' });

    expect(env.APP_PORT).toBe(8080);
    expect(env.DATABASE_POOL_MAX).toBe(25);
  });

  it('rejects a port outside the valid range', () => {
    expect(() => loadEnv({ APP_PORT: '99999' })).toThrow(/Invalid environment configuration/);
  });

  it('rejects an unknown NODE_ENV rather than silently accepting it', () => {
    expect(() => loadEnv({ NODE_ENV: 'staging' })).toThrow(/Invalid environment configuration/);
  });

  it('rejects a DATABASE_URL that is not a URL', () => {
    expect(() => loadEnv({ DATABASE_URL: 'not-a-url' })).toThrow(
      /Invalid environment configuration/,
    );
  });

  it('derives DATABASE_URL from the POSTGRES_* parts when it is not set', () => {
    const env = loadEnv({
      POSTGRES_HOST: 'localhost',
      POSTGRES_PORT: '5433',
      POSTGRES_USER: 'northwind',
      POSTGRES_PASSWORD: 'northwind_dev_pw',
      POSTGRES_DB: 'northwind_dev',
    });

    expect(env.DATABASE_URL).toBe(
      'postgres://northwind:northwind_dev_pw@localhost:5433/northwind_dev',
    );
  });

  it('follows a changed password without a second value to update', () => {
    // This is the regression the derivation exists to prevent: previously
    // DATABASE_URL was a hardcoded default, so editing POSTGRES_PASSWORD in
    // .env left the API authenticating with the old one.
    const env = loadEnv({ POSTGRES_PASSWORD: 'rotated-secret' });

    expect(env.DATABASE_URL).toContain('rotated-secret');
    expect(env.DATABASE_URL).not.toContain('northwind_dev_pw');
  });

  it('honours an explicit DATABASE_URL over the parts', () => {
    const explicit = 'postgres://someone:else@managed.example.com:5432/prod?sslmode=require';
    const env = loadEnv({ DATABASE_URL: explicit, POSTGRES_HOST: 'ignored' });

    expect(env.DATABASE_URL).toBe(explicit);
  });

  it('applies the compose overrides that redirect the API to the db service', () => {
    // docker-compose.yml overrides only POSTGRES_HOST/POSTGRES_PORT; the
    // credentials still come from the developer's .env.
    const env = loadEnv({
      POSTGRES_HOST: 'db',
      POSTGRES_PORT: '5432',
      POSTGRES_PASSWORD: 'team-chosen-pw',
    });

    expect(env.DATABASE_URL).toBe('postgres://northwind:team-chosen-pw@db:5432/northwind_dev');
  });

  it('rejects a POSTGRES_PORT outside the valid range', () => {
    expect(() => loadEnv({ POSTGRES_PORT: '0' })).toThrow(/Invalid environment configuration/);
  });
});

describe('buildDatabaseUrl', () => {
  const base = {
    POSTGRES_USER: 'northwind',
    POSTGRES_PASSWORD: 'plain',
    POSTGRES_HOST: 'localhost',
    POSTGRES_PORT: 5432,
    POSTGRES_DB: 'northwind_dev',
  };

  it('composes a well-formed connection string', () => {
    expect(buildDatabaseUrl(base)).toBe('postgres://northwind:plain@localhost:5432/northwind_dev');
  });

  it('percent-encodes a password containing URL-significant characters', () => {
    // An unescaped '@' would split the authority and produce a baffling
    // authentication error instead of an obvious configuration mistake.
    const url = buildDatabaseUrl({ ...base, POSTGRES_PASSWORD: 'p@ss:w/rd' });

    expect(url).toBe('postgres://northwind:p%40ss%3Aw%2Frd@localhost:5432/northwind_dev');
    expect(() => new URL(url)).not.toThrow();
    expect(new URL(url).hostname).toBe('localhost');
  });

  it('produces a URL the API can actually parse back', () => {
    const url = buildDatabaseUrl({ ...base, POSTGRES_PASSWORD: 'a b&c' });
    const parsed = new URL(url);

    expect(decodeURIComponent(parsed.password)).toBe('a b&c');
    expect(parsed.port).toBe('5432');
  });

  it('names the offending variable in the error message', () => {
    expect(() => loadEnv({ LOG_LEVEL: 'chatty' })).toThrow(/LOG_LEVEL/);
  });
});

describe('parseCorsOrigin', () => {
  it('treats * as allow-any', () => {
    expect(parseCorsOrigin('*')).toBe(true);
  });

  it('treats an empty value as allow-any', () => {
    expect(parseCorsOrigin('   ')).toBe(true);
  });

  it('splits a comma-separated list and trims whitespace', () => {
    expect(parseCorsOrigin('http://localhost:5173, http://localhost:3000')).toEqual([
      'http://localhost:5173',
      'http://localhost:3000',
    ]);
  });

  it('drops empty entries from a trailing comma', () => {
    expect(parseCorsOrigin('http://localhost:5173,')).toEqual(['http://localhost:5173']);
  });
});
