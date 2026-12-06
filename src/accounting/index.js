'use strict';

const { createInterface } = require('node:readline');
const { stdin, stdout, stderr } = require('node:process');

const INITIAL_BALANCE_CENTS = 100000;
const MAX_AMOUNT_CENTS = 99999999;

function parseAmount(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const match = /^(\d{1,6})(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) {
    return null;
  }

  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

function formatBalance(balanceCents) {
  const wholeUnits = Math.floor(balanceCents / 100);
  const fractionalUnits = balanceCents % 100;
  return `${String(wholeUnits).padStart(6, '0')}.${String(fractionalUnits).padStart(2, '0')}`;
}

function assertAmount(amountCents) {
  if (!Number.isSafeInteger(amountCents) || amountCents < 0 || amountCents > MAX_AMOUNT_CENTS) {
    throw new RangeError('Amount is outside the supported range.');
  }
}

function createAccountStore(initialBalanceCents = INITIAL_BALANCE_CENTS) {
  assertAmount(initialBalanceCents);
  let balanceCents = initialBalanceCents;

  return {
    readBalance() {
      return balanceCents;
    },

    credit(amountCents) {
      assertAmount(amountCents);
      if (balanceCents + amountCents > MAX_AMOUNT_CENTS) {
        return false;
      }

      balanceCents += amountCents;
      return true;
    },

    debit(amountCents) {
      assertAmount(amountCents);
      if (amountCents > balanceCents) {
        return false;
      }

      balanceCents -= amountCents;
      return true;
    },
  };
}

function displayMenu(output) {
  output.write([
    '--------------------------------',
    'Account Management System',
    '1. View Balance',
    '2. Credit Account',
    '3. Debit Account',
    '4. Exit',
    '--------------------------------',
    'Enter your choice (1-4):',
    '',
  ].join('\n'));
}

function createLineReader(input, output) {
  const interfaceInstance = createInterface({ input, terminal: false });
  const lines = [];
  const waitingReaders = [];
  let closed = false;

  interfaceInstance.on('line', (line) => {
    const resolve = waitingReaders.shift();
    if (resolve) {
      resolve(line);
    } else {
      lines.push(line);
    }
  });

  interfaceInstance.on('close', () => {
    closed = true;
    while (waitingReaders.length > 0) {
      waitingReaders.shift()(undefined);
    }
  });

  return {
    question(prompt = '') {
      output.write(prompt);
      if (lines.length > 0) {
        return Promise.resolve(lines.shift());
      }
      if (closed) {
        return Promise.resolve(undefined);
      }
      return new Promise((resolve) => waitingReaders.push(resolve));
    },
    close() {
      interfaceInstance.close();
    },
  };
}

async function promptAmount(rl, output, operation) {
  while (true) {
    output.write(`Enter ${operation} amount:\n`);
    const input = await rl.question('');
    if (input === undefined) {
      return undefined;
    }

    const amountCents = parseAmount(input);
    if (amountCents !== null) {
      return amountCents;
    }

    output.write('Invalid amount. Enter a non-negative amount up to 999999.99 with no more than two decimal places.\n');
  }
}

async function runAccountingApp({ input = stdin, output = stdout } = {}) {
  const rl = createLineReader(input, output);
  const account = createAccountStore();
  let continueRunning = true;

  try {
    while (continueRunning) {
      displayMenu(output);
      const inputChoice = await rl.question('');
      if (inputChoice === undefined) {
        output.write('Input ended. Exiting the program.\n');
        break;
      }

      const choice = inputChoice.trim();

      switch (choice) {
        case '1':
          output.write(`Current balance: ${formatBalance(account.readBalance())}\n`);
          break;
        case '2': {
          const amountCents = await promptAmount(rl, output, 'credit');
          if (amountCents === undefined) {
            output.write('Input ended. Exiting the program.\n');
            continueRunning = false;
            break;
          }

          if (account.credit(amountCents)) {
            output.write(`Amount credited. New balance: ${formatBalance(account.readBalance())}\n`);
          } else {
            output.write('Credit would exceed the maximum supported balance.\n');
          }
          break;
        }
        case '3': {
          const amountCents = await promptAmount(rl, output, 'debit');
          if (amountCents === undefined) {
            output.write('Input ended. Exiting the program.\n');
            continueRunning = false;
            break;
          }

          if (account.debit(amountCents)) {
            output.write(`Amount debited. New balance: ${formatBalance(account.readBalance())}\n`);
          } else {
            output.write('Insufficient funds for this debit.\n');
          }
          break;
        }
        case '4':
          continueRunning = false;
          output.write('Exiting the program. Goodbye!\n');
          break;
        default:
          output.write('Invalid choice, please select 1-4.\n');
      }
    }
  } finally {
    rl.close();
  }
}

if (require.main === module) {
  runAccountingApp().catch((error) => {
    stderr.write(`Unable to run the accounting application: ${error.message}\n`);
    process.exitCode = 1;
  });
}

module.exports = {
  INITIAL_BALANCE_CENTS,
  MAX_AMOUNT_CENTS,
  createAccountStore,
  formatBalance,
  parseAmount,
  runAccountingApp,
};
