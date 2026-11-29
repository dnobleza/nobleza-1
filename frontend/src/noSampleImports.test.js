import { describe, expect, it } from 'vitest';

// import.meta.glob is a Vite feature: it loads every file that matches the
// pattern. "?raw" gives us each file as plain text.
// The result looks like { './App.jsx': 'file contents', ... }.
const files = import.meta.glob('./**/*.{js,jsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
});

// Written in two halves so this file does not match itself.
const SAMPLE_NAME = 'dashboard' + 'Sample';

describe('sample data', () => {
  it('is gone and nothing imports it', () => {
    const offenders = Object.entries(files)
      .filter(
        ([path, text]) =>
          path.includes(SAMPLE_NAME) || text.includes(SAMPLE_NAME),
      )
      .map(([path]) => path);

    expect(Object.keys(files)).toContain('./App.jsx');
    expect(offenders).toEqual([]);
  });
});
