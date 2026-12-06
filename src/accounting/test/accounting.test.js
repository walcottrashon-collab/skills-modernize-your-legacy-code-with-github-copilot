'use strict';

const assert = require('node:assert/strict');
const { PassThrough, Writable } = require('node:stream');
const test = require('node:test');
const {
  INITIAL_BALANCE_CENTS,
  MAX_AMOUNT_CENTS,
  createAccountStore,
  formatBalance,
  parseAmount,
  runAccountingApp,
} = require('../index.js');

async function runApp(inputText) {
  const input = new PassThrough();
  let outputText = '';
  const output = new Writable({
    write(chunk, encoding, callback) {
      outputText += chunk.toString();
      callback();
    },
  });

  const app = runAccountingApp({ input, output });
  input.end(inputText);
  await app;
  return outputText;
}

function assertOutputContains(output, ...expectedText) {
  for (const text of expectedText) {
    assert.ok(output.includes(text), `Expected output to contain: ${text}`);
  }
}

test('TC-001: displays all four account menu options', async () => {
  const output = await runApp('4\n');

  assertOutputContains(
    output,
    '1. View Balance',
    '2. Credit Account',
    '3. Debit Account',
    '4. Exit',
  );
});

test('TC-002: starts with and displays a 1000.00 balance', async () => {
  const output = await runApp('1\n4\n');

  assertOutputContains(output, 'Current balance: 001000.00');
});

test('TC-003: credits a positive amount and retains the updated balance', async () => {
  const output = await runApp('2\n125.50\n1\n4\n');

  assertOutputContains(
    output,
    'Amount credited. New balance: 001125.50',
    'Current balance: 001125.50',
  );
});

test('TC-004: accepts a zero credit without changing the balance', async () => {
  const output = await runApp('2\n0.00\n1\n4\n');

  assertOutputContains(
    output,
    'Amount credited. New balance: 001000.00',
    'Current balance: 001000.00',
  );
});

test('TC-005: debits an amount below the available balance', async () => {
  const output = await runApp('3\n250.25\n1\n4\n');

  assertOutputContains(
    output,
    'Amount debited. New balance: 000749.75',
    'Current balance: 000749.75',
  );
});

test('TC-006: allows a debit equal to the full balance', async () => {
  const output = await runApp('3\n1000.00\n1\n4\n');

  assertOutputContains(
    output,
    'Amount debited. New balance: 000000.00',
    'Current balance: 000000.00',
  );
  assert.equal(output.includes('Insufficient funds'), false);
});

test('TC-007: rejects a debit larger than the balance without changing it', async () => {
  const output = await runApp('3\n1000.01\n1\n4\n');

  assertOutputContains(
    output,
    'Insufficient funds for this debit.',
    'Current balance: 001000.00',
  );
});

test('TC-008: accepts a zero debit without changing the balance', async () => {
  const output = await runApp('3\n0.00\n1\n4\n');

  assertOutputContains(
    output,
    'Amount debited. New balance: 001000.00',
    'Current balance: 001000.00',
  );
});

test('TC-009: reports invalid menu choices and continues showing the menu', async () => {
  const output = await runApp('0\n5\n4\n');

  assert.equal((output.match(/Invalid choice, please select 1-4\./g) ?? []).length, 2);
  assert.equal((output.match(/Account Management System/g) ?? []).length, 3);
});

test('TC-010: exits and displays the goodbye message', async () => {
  const output = await runApp('4\n');

  assertOutputContains(output, 'Exiting the program. Goodbye!');
});

test('TC-011: retains sequential credits and debits during one run', async () => {
  const output = await runApp('2\n25.00\n1\n3\n10.00\n1\n4\n');

  assertOutputContains(
    output,
    'Current balance: 001025.00',
    'Amount debited. New balance: 001015.00',
  );
  assert.equal((output.match(/Current balance: 001015\.00/g) ?? []).length, 1);
});

test('TC-012: resets the in-memory balance when the application restarts', async () => {
  const firstRun = await runApp('2\n25.00\n4\n');
  const secondRun = await runApp('1\n4\n');

  assertOutputContains(firstRun, 'Amount credited. New balance: 001025.00');
  assertOutputContains(secondRun, 'Current balance: 001000.00');
});

test('TC-013: rejects a negative amount without applying it', async () => {
  const output = await runApp('2\n-1.00\n0.00\n1\n4\n');

  assertOutputContains(
    output,
    'Invalid amount.',
    'Amount credited. New balance: 001000.00',
    'Current balance: 001000.00',
  );
});

test('TC-014: rejects non-numeric amount input and prompts again', async () => {
  const output = await runApp('2\nabc\n125.50\n1\n4\n');

  assertOutputContains(
    output,
    'Invalid amount.',
    'Amount credited. New balance: 001125.50',
    'Current balance: 001125.50',
  );
});

test('TC-015: rejects a credit that would exceed balance capacity', async () => {
  const output = await runApp('2\n999000.00\n1\n4\n');

  assertOutputContains(
    output,
    'Credit would exceed the maximum supported balance.',
    'Current balance: 001000.00',
  );
});

test('TC-016: rejects a maximum-field debit when funds are insufficient', async () => {
  const output = await runApp('3\n999999.99\n1\n4\n');

  assertOutputContains(
    output,
    'Insufficient funds for this debit.',
    'Current balance: 001000.00',
  );
});

test('amount parsing preserves cents and rejects unsupported formats', () => {
  assert.equal(parseAmount('125.50'), 12550);
  assert.equal(parseAmount('0'), 0);
  assert.equal(parseAmount('999999.99'), MAX_AMOUNT_CENTS);
  assert.equal(parseAmount('-1.00'), null);
  assert.equal(parseAmount('1000000.00'), null);
  assert.equal(parseAmount('1.001'), null);
  assert.equal(parseAmount('abc'), null);
  assert.equal(parseAmount(undefined), null);
});

test('account store keeps exact balances and leaves state unchanged on rejection', () => {
  const account = createAccountStore();

  assert.equal(account.readBalance(), INITIAL_BALANCE_CENTS);
  assert.equal(account.credit(12550), true);
  assert.equal(account.readBalance(), 112550);
  assert.equal(account.debit(200000), false);
  assert.equal(account.readBalance(), 112550);
  assert.equal(account.debit(112550), true);
  assert.equal(account.readBalance(), 0);
  assert.equal(formatBalance(account.readBalance()), '000000.00');

  const maxedAccount = createAccountStore(MAX_AMOUNT_CENTS);
  assert.equal(maxedAccount.credit(1), false);
  assert.equal(maxedAccount.readBalance(), MAX_AMOUNT_CENTS);
});
