# COBOL Account Management System

This directory documents the COBOL programs under `src/cobol/`. Together, they
provide a menu-driven student account balance demo with balance viewing,
credits, and debits.

## Program files

### `src/cobol/main.cob` — `MainProgram`

Runs the interactive menu and dispatches account actions to `Operations`.

- Shows options to view the balance, credit the account, debit the account, or
  exit.
- Calls `Operations` with `TOTAL`, `CREDIT`, or `DEBIT` for the selected action.
- Reports invalid menu selections and exits when option 4 is chosen.

### `src/cobol/operations.cob` — `Operations`

Implements the account actions and communicates with `DataProgram` to read or
update the balance.

- `TOTAL`: reads and displays the current balance.
- `CREDIT`: prompts for an amount, adds it to the balance, saves the result,
  and displays the new balance.
- `DEBIT`: prompts for an amount and subtracts it only if the balance is at
  least that amount; otherwise, it reports insufficient funds.

### `src/cobol/data.cob` — `DataProgram`

Provides simple in-memory balance storage for `Operations`.

- `READ`: copies the stored balance to the caller.
- `WRITE`: copies the caller's balance into storage.
- Initializes the stored balance to `1000.00`.

## Student account rules and limitations

- The account starts with a balance of `1000.00`.
- A debit is allowed when the current balance is greater than or equal to the
  requested amount. A debit that exceeds the balance is rejected without
  changing it.
- A credit adds the entered amount; the program does not enforce a balance
  ceiling.
- Amounts use a numeric field with six integer digits and two implied decimal
  places (`PIC 9(6)V99`).
- The program does not validate entered amounts as positive or handle malformed
  input explicitly. In particular, negative amounts can produce unintended
  results; positive-only amount validation is not implemented.
- The balance is stored in program memory, not persisted to a file or database,
  so it resets to `1000.00` when the program is restarted.

## Application sequence

```mermaid
sequenceDiagram
    actor User
    participant Main as MainProgram
    participant Ops as Operations
    participant Data as DataProgram

    loop Until the user exits
        Main->>User: Display menu and request choice
        User->>Main: Enter choice
        alt View balance
            Main->>Ops: Call TOTAL
            Ops->>Data: Call READ
            Data-->>Ops: Return stored balance
            Ops-->>User: Display current balance
        else Credit account
            Main->>Ops: Call CREDIT
            Ops->>User: Request credit amount
            User->>Ops: Enter amount
            Ops->>Data: Call READ
            Data-->>Ops: Return stored balance
            Ops->>Ops: Add amount to balance
            Ops->>Data: Call WRITE with updated balance
            Data-->>Ops: Store updated balance
            Ops-->>User: Display new balance
        else Debit account
            Main->>Ops: Call DEBIT
            Ops->>User: Request debit amount
            User->>Ops: Enter amount
            Ops->>Data: Call READ
            Data-->>Ops: Return stored balance
            alt Balance covers debit
                Ops->>Ops: Subtract amount from balance
                Ops->>Data: Call WRITE with updated balance
                Data-->>Ops: Store updated balance
                Ops-->>User: Display new balance
            else Insufficient funds
                Ops-->>User: Display insufficient funds
            end
        else Exit
            Main->>Main: Stop menu loop
            Main-->>User: Display goodbye message
        else Invalid choice
            Main-->>User: Display invalid choice message
        end
    end
```

## Node.js application

The consolidated Node.js version is in [`src/accounting/index.js`](../src/accounting/index.js).
It keeps balances in memory for the duration of a run and uses integer cents to
avoid floating-point arithmetic. Zero-value transactions remain allowed;
negative or malformed amounts are rejected, and credits that exceed the
six-digit balance capacity are declined without changing the balance.

From the repository root, install the app prerequisites and start it with:

```bash
cd src/accounting
npm install
npm start
```

The app uses only Node.js built-in modules, so there are no third-party runtime
dependencies. It can also be started with the **Run Accounting Application**
configuration in `.vscode/launch.json`.
