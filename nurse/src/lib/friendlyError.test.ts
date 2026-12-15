import { describe, expect, it } from 'vitest';
import { friendlyError, GENERIC_ERROR, OFFLINE_ERROR } from './friendlyError';

describe('nurse friendlyError', () => {
  it('turns the API client network object into the offline sentence, not CORS advice', () => {
    const networkError = { status: 0, code: 'network_error', detail: 'Could not reach the API endpoint. Check the API URL, internet connection, DNS/TLS and CORS configuration.' };
    expect(friendlyError(networkError, 'Could not save.')).toBe(OFFLINE_ERROR);
  });

  it.each([
    new TypeError('Failed to fetch'),
    new SyntaxError('Unexpected token < in JSON'),
    new Error('<!DOCTYPE html><html></html>'),
  ])('hides technical errors', (error) => {
    expect(friendlyError(error, 'Could not load visits.')).not.toMatch(/fetch|token|doctype|html/i);
  });

  it('uses the fallback for 5xx and keeps a clear 4xx sentence from detail', () => {
    expect(friendlyError({ status: 500, detail: 'Traceback (most recent call last)' }, 'Could not save.')).toBe('Could not save.');
    expect(friendlyError({ status: 403, detail: 'You do not have access to this client.' })).toBe('You do not have access to this client.');
  });

  it('has a generic default', () => {
    expect(friendlyError(null)).toBe(GENERIC_ERROR);
  });
});
