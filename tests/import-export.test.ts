import assert from 'node:assert/strict';
import test from 'node:test';

import {
  suggestColumnMappings,
  updateColumnMapping,
  type ImportTargetColumn,
  type RawImportRow
} from '../lib/import-export/columnMapper.ts';
import {exportRowsToCsv} from '../lib/import-export/parseCsv.ts';
import {exportRowsToXlsxBuffer} from '../lib/import-export/parseXlsx.ts';
import {
  detectNumberFormat,
  type ImportRowValidator,
  type ImportValidationIssue,
  parseLocalizedNumber,
  validateMappedRows
} from '../lib/import-export/validators.ts';

const tolerance = 1e-9;

function approxEqual(actual: number, expected: number, epsilon = tolerance): void {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `Expected ${actual} to be within ${epsilon} of ${expected}`
  );
}

const targetColumns: readonly ImportTargetColumn[] = [
  {
    key: 'joint_number',
    label: 'Joint number',
    required: true,
    type: 'string',
    aliases: ['Pipe No', 'Joint #', 'Numero de junta']
  },
  {
    key: 'length',
    label: 'Length',
    required: true,
    type: 'number',
    unit: 'ft',
    aliases: ['Longitud', 'Longitud (m)', 'Length (ft)']
  },
  {
    key: 'outer_diameter',
    label: 'Outer diameter',
    required: false,
    type: 'number',
    unit: 'in',
    aliases: ['OD', 'OD in']
  },
  {
    key: 'notes',
    label: 'Notes',
    required: false,
    type: 'string',
    aliases: ['Description / notes']
  }
];

const surveyTargetColumns: readonly ImportTargetColumn[] = [
  {
    key: 'md',
    label: 'MD',
    required: true,
    type: 'number',
    unit: 'ft',
    aliases: ['Measured depth', 'MD ft']
  },
  {
    key: 'inclination',
    label: 'Inclination (deg)',
    required: true,
    type: 'number',
    aliases: ['Inc', 'Inclination']
  },
  {
    key: 'azimuth',
    label: 'Azimuth (deg)',
    required: true,
    type: 'number',
    aliases: ['Azm', 'Azimuth']
  },
  {
    key: 'tvd',
    label: 'TVD',
    type: 'number',
    unit: 'ft',
    aliases: ['TVD ft']
  },
  {
    key: 'northing',
    label: 'Northing',
    type: 'number',
    unit: 'ft',
    aliases: ['Northing ft']
  },
  {
    key: 'remarks',
    label: 'Remarks',
    type: 'string',
    aliases: ['Notes']
  }
];

const validateSurveyRows: ImportRowValidator = ({rows}) => {
  const issues: ImportValidationIssue[] = [];
  let previousMd: number | null = null;

  rows.forEach((row, rowIndex) => {
    const md = typeof row.md === 'number' ? row.md : null;
    const inclination =
      typeof row.inclination === 'number' ? row.inclination : null;
    const azimuth = typeof row.azimuth === 'number' ? row.azimuth : null;

    if (md !== null) {
      if (previousMd !== null && md <= previousMd) {
        issues.push({
          rowIndex,
          columnKey: 'md',
          severity: 'error',
          message: 'MD must be strictly increasing from the previous station.'
        });
      }

      previousMd = md;
    }

    if (inclination !== null && (inclination < 0 || inclination > 180)) {
      issues.push({
        rowIndex,
        columnKey: 'inclination',
        severity: 'error',
        message: 'Inclination must be between 0 and 180 degrees.'
      });
    }

    if (azimuth !== null && (azimuth < 0 || azimuth >= 360)) {
      issues.push({
        rowIndex,
        columnKey: 'azimuth',
        severity: 'error',
        message: 'Azimuth must be greater than or equal to 0 and less than 360 degrees.'
      });
    }
  });

  return issues;
};

test('suggests mappings for mismatched localized headers and normalizes units', () => {
  const rows: readonly RawImportRow[] = [
    {
      'Pipe No': 'DP-001',
      'Longitud (m)': '3,048',
      'OD in': '5',
      'Description / notes': 'Localized header row'
    }
  ];
  const sourceColumns = Object.keys(rows[0]);
  const suggestedMappings = suggestColumnMappings(sourceColumns, targetColumns);
  const lengthMapping = suggestedMappings.find(
    (mapping) => mapping.targetKey === 'length'
  );

  assert.equal(lengthMapping?.sourceColumn, 'Longitud (m)');
  assert.equal(lengthMapping?.matchReason, 'alias');

  const mappings = updateColumnMapping(suggestedMappings, 'length', {
    sourceUnit: 'm',
    targetUnit: 'ft'
  });
  const result = validateMappedRows({
    rows,
    targetColumns,
    mappings,
    numberFormat: {decimalSeparator: ','}
  });

  assert.equal(result.valid, true);
  assert.equal(result.errors.length, 0);
  assert.equal(result.mappingErrors.length, 0);
  assert.equal(result.rows[0].joint_number, 'DP-001');
  approxEqual(Number(result.rows[0].length), 10);
  assert.equal(result.rows[0].outer_diameter, 5);
});

test('allows unmapped optional columns but blocks missing required mappings', () => {
  const rows: readonly RawImportRow[] = [
    {
      'Pipe No': 'DP-001'
    }
  ];
  const sourceColumns = Object.keys(rows[0]);
  const suggestedMappings = suggestColumnMappings(sourceColumns, targetColumns);
  const result = validateMappedRows({
    rows,
    targetColumns,
    mappings: suggestedMappings,
    numberFormat: {decimalSeparator: '.'}
  });

  assert.equal(result.valid, false);
  assert.deepEqual(result.mappingErrors, ['Length is required but is not mapped.']);
  assert.equal(result.errors.length, 0);
});

test('reports missing required cell values after mapping', () => {
  const rows: readonly RawImportRow[] = [
    {
      'Pipe No': '',
      'Longitud (m)': '3,048'
    }
  ];
  const mappings = updateColumnMapping(
    suggestColumnMappings(Object.keys(rows[0]), targetColumns),
    'length',
    {
      sourceUnit: 'm',
      targetUnit: 'ft'
    }
  );
  const result = validateMappedRows({
    rows,
    targetColumns,
    mappings,
    numberFormat: {decimalSeparator: ','}
  });

  assert.equal(result.valid, false);
  assert.equal(result.errors.length, 1);
  assert.equal(result.errors[0].columnKey, 'joint_number');
  assert.match(result.errors[0].message, /required/);
});

test('detects decimal comma and parses thousands separators', () => {
  const detected = detectNumberFormat(['1.234,56', '2.345,67']);

  assert.equal(detected.decimalSeparator, ',');
  assert.equal(detected.thousandsSeparator, '.');
  assert.equal(parseLocalizedNumber('1.234,56', detected).value, 1234.56);
  assert.equal(parseLocalizedNumber('1,234.56').value, 1234.56);
});

test('blocks XLSX export because the parser dependency is disabled', async () => {
  await assert.rejects(
    () => exportRowsToXlsxBuffer([], []),
    /XLSX import\/export is disabled/
  );
});

test('exports arbitrary rows to CSV with unit headers', () => {
  const csv = exportRowsToCsv(
    [
      {
        joint_number: 'DP-001',
        length: 31.5,
        notes: 'Needs, quoting'
      }
    ],
    targetColumns
  );

  assert.match(csv, /Length \(ft\)/);
  assert.match(csv, /"Needs, quoting"/);
});

test('validates survey imports for required minimum fields and optional calculated columns', () => {
  const rows: readonly RawImportRow[] = [
    {
      'MD ft': '0',
      Inc: '0',
      Azm: '0',
      'TVD ft': '0',
      'Northing ft': '0',
      Notes: 'Surface'
    },
    {
      'MD ft': '500',
      Inc: '4.5',
      Azm: '91',
      'TVD ft': '499.2',
      'Northing ft': '12.2',
      Notes: 'Imported optional calculated fields'
    }
  ];
  const mappings = suggestColumnMappings(Object.keys(rows[0]), surveyTargetColumns);
  const result = validateMappedRows({
    rows,
    targetColumns: surveyTargetColumns,
    mappings,
    numberFormat: {decimalSeparator: '.'},
    rowValidators: [validateSurveyRows]
  });

  assert.equal(result.valid, true);
  assert.equal(result.rows[1].md, 500);
  assert.equal(result.rows[1].tvd, 499.2);
  assert.equal(result.rows[1].northing, 12.2);
});

test('blocks survey imports with non-increasing MD and out-of-range angles', () => {
  const rows: readonly RawImportRow[] = [
    {
      'MD ft': '500',
      Inc: '181',
      Azm: '90'
    },
    {
      'MD ft': '400',
      Inc: '2',
      Azm: '360'
    }
  ];
  const result = validateMappedRows({
    rows,
    targetColumns: surveyTargetColumns,
    mappings: suggestColumnMappings(Object.keys(rows[0]), surveyTargetColumns),
    numberFormat: {decimalSeparator: '.'},
    rowValidators: [validateSurveyRows]
  });

  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) => error.columnKey === 'md'));
  assert.ok(result.errors.some((error) => error.columnKey === 'inclination'));
  assert.ok(result.errors.some((error) => error.columnKey === 'azimuth'));
});
