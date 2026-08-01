import { describe, expect, it } from 'vitest';

import { describeError } from '../src/db/pool.js';

/**
 * These guard the diagnostics in the /readyz payload. A health endpoint that
 * reports an empty error string is actively misleading — it tells you the
 * database is down while withholding the one detail that explains why.
 */
describe('describeError', () => {
  it('uses the message of an ordinary Error', () => {
    expect(describeError(new Error('connection refused'))).toBe('connection refused');
  });

  it('unwraps an AggregateError, whose own message is empty', () => {
    // This is the real shape Node produces when nothing is listening on the
    // database port: happy-eyeballs tries IPv6 and IPv4, then aggregates.
    const aggregate = new AggregateError([
      new Error('connect ECONNREFUSED ::1:5433'),
      new Error('connect ECONNREFUSED 127.0.0.1:5433'),
    ]);

    const described = describeError(aggregate);

    expect(described).not.toBe('');
    expect(described).toContain('ECONNREFUSED');
    expect(described).toContain('127.0.0.1:5433');
  });

  it('collapses duplicate causes from the IPv6/IPv4 retry pair', () => {
    const aggregate = new AggregateError([
      new Error('connect ECONNREFUSED'),
      new Error('connect ECONNREFUSED'),
    ]);

    expect(describeError(aggregate)).toBe('connect ECONNREFUSED');
  });

  it('falls back to name and code when an Error carries no message', () => {
    const error = Object.assign(new Error(''), { code: 'ECONNRESET' });

    expect(describeError(error)).toBe('Error: ECONNRESET');
  });

  it('never returns an empty string for an empty AggregateError', () => {
    expect(describeError(new AggregateError([]))).not.toBe('');
  });

  it('handles values that are not Errors at all', () => {
    expect(describeError('plain string failure')).toBe('plain string failure');
    expect(describeError({})).toBe('Unknown error');
  });
});
