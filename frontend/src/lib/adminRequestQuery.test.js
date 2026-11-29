import { describe, expect, it } from 'vitest';
import { readListQuery, toApiQuery } from './adminRequestQuery';

const read = (text) => readListQuery(new URLSearchParams(text));

describe('readListQuery', () => {
  it('reads good values', () => {
    expect(read('status=in_review&search=bakery&page=2')).toEqual({
      status: 'in_review',
      search: 'bakery',
      page: 2,
    });
  });

  it('uses the defaults when the address has nothing', () => {
    expect(read('')).toEqual({ status: '', search: '', page: 1 });
  });

  it.each(['draft', 'nope', 'quoted,declined'])('drops status=%s', (status) => {
    expect(read(`status=${status}`).status).toBe('');
  });

  it.each(['0', '-1', '1.5', 'abc', '10001'])('turns page=%s into 1', (page) => {
    expect(read(`page=${page}`).page).toBe(1);
  });

  it('trims the search and cuts it to 100 characters', () => {
    expect(read('search=%20%20hi%20%20').search).toBe('hi');
    expect(read(`search=${'a'.repeat(150)}`).search).toHaveLength(100);
    // A null character would be refused by the backend.
    expect(read('search=a%00b').search).toBe('ab');
  });
});

describe('toApiQuery', () => {
  it('sends only status, search and page', () => {
    const query = { status: 'quoted', search: 'a & b', page: 3, extra: 'x' };
    expect(toApiQuery(query)).toBe('status=quoted&search=a+%26+b&page=3');
  });

  it('leaves out empty values and page 1', () => {
    expect(toApiQuery({ status: '', search: '', page: 1 })).toBe('');
  });
});
