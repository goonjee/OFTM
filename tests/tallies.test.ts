import assert from 'node:assert/strict';
import test from 'node:test';

import {
  calculateCumulativeLength,
  withCumulativeLengths
} from '../lib/tallies/cumulative.ts';

test('calculates cumulative tally length from numeric rows', () => {
  assert.equal(
    calculateCumulativeLength([
      {length: 31.5},
      {length: 30.25},
      {length: 29.75}
    ]),
    91.5
  );
});

test('ignores blank and invalid tally lengths', () => {
  assert.equal(
    calculateCumulativeLength([
      {length: '31.5'},
      {length: ''},
      {length: 'not-a-number'},
      {length: null}
    ]),
    31.5
  );
});

test('adds running cumulative length to each row', () => {
  const rows = withCumulativeLengths([
    {length: 10, name: 'one'},
    {length: 12.5, name: 'two'},
    {length: 7.5, name: 'three'}
  ]);

  assert.deepEqual(
    rows.map((row) => row.cumulativeLength),
    [10, 22.5, 30]
  );
});
