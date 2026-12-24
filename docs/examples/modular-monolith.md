# Modular monolith

**Audience:** anyone writing a config for one codebase that holds several areas of a business.
**Purpose:** a worked config where one rule covers every area and one archetype sets the limits inside each, showing
when a single area needs a line of its own.

```text
src/
├── areas/
│   ├── billing/                    invoices customers for the hours worked
│   │   ├── index.ts                the area's entry
│   │   ├── rules/amountDue.ts      what an invoice comes to
│   │   └── store/invoices.ts       saves invoices with pg
│   ├── customers/index.ts          who the business sells to
│   ├── payroll/index.ts            what the business pays its staff
│   └── recruiting/index.ts         open positions
└── main.ts                         puts the areas together
```

An area is a folder under `src/areas`, reached only through its `index.ts`, and by default it uses no other area.
`everyOtherArea` says so once, for each folder there without a line of its own, since [the more specific `dir` claims a
folder](../config.md#modules). A new area needs no new line.

The `area` archetype sets the parts an area may have, and the limits on each. `rules` holds the business rules and
reaches nothing else, so they stay free of the database. `store` may use the rules and is the only part granted `pg`.
`index.ts` may use both. An area has only the parts it needs.

Two areas have lines of their own:

- `billing` may use `customers`, because an invoice names who it is for. No other area may, so its limits differ from
  the rule.
- `customers` has the same limits as every other area. It has a line because `billing` names it: a module can only be
  granted by name, and granting `everyOtherArea` would let `billing` into `payroll` and `recruiting` too.

```yaml warp.yaml
project:
  modules:
    areas:
      dir: src/areas
      modules:
        billing: { dir: billing, archetype: area, dependencies: [customers] }
        customers: { dir: customers, archetype: area }
        everyOtherArea: { dir: '*', archetype: area }
    main:
      files: src/main.ts
      dependencies: [areas]
      public: true
      ruleset: [warp:wiring]
  ruleset: [warp:boundaries, warp:cohesion, warp:coupling]

archetypes:
  area:
    entry: index.ts
    modules:
      rules: { dir: rules }
      store: { dir: store, dependencies: [rules, npm:pg] }
```

```ts src/areas/customers/index.ts
export const customerName = (id: string): string => `Customer ${id}`;
```

```ts src/areas/payroll/index.ts
export const hourlyPay = (staffId: string): number => (staffId.startsWith('senior') ? 60 : 40);
```

```ts src/areas/recruiting/index.ts
export const openPositions = (): string[] => ['Bookkeeper'];
```

```ts src/areas/billing/rules/amountDue.ts
export interface Work {
  hours: number;
  rate: number;
}

export const amountDue = (work: Work): number => work.hours * work.rate;
```

```ts src/areas/billing/store/invoices.ts
import pg from 'pg';
import { amountDue, type Work } from '../rules/amountDue.ts';

const pool = new pg.Pool();

export const saveInvoice = async (customer: string, work: Work): Promise<void> => {
  await pool.query('insert into invoices values ($1, $2)', [customer, amountDue(work)]);
};
```

An invoice charges each hour at twice what the person who worked it is paid, so `billing` asks `payroll`:

```ts src/areas/billing/index.ts
import { customerName } from '../customers/index.ts';
import { hourlyPay } from '../payroll/index.ts';
import { saveInvoice } from './store/invoices.ts';

export const invoice = (customerId: string, staffId: string, hours: number): Promise<void> =>
  saveInvoice(customerName(customerId), { hours, rate: hourlyPay(staffId) * 2 });
```

```ts src/main.ts
import { invoice } from './areas/billing/index.ts';
import { customerName } from './areas/customers/index.ts';
import { hourlyPay } from './areas/payroll/index.ts';
import { openPositions } from './areas/recruiting/index.ts';

export const app = { invoice, customerName, hourlyPay, openPositions };
```

`payroll` offers `hourlyPay` through its entry, for `main` to use, so the entry alone would let this import through.
`billing` is granted `customers` and no other area, so the import is a finding. The fix is in the code, as [fixing
findings](../fixing-findings.md#read-it-as-a-question-about-the-design) describes: `billing` keeps the rates it charges,
and an invoice no longer gives away what someone earns.

The message also offers a config fix, adding `everyOtherArea` to `billing`'s `dependencies`. That would grant `payroll`
and `recruiting` together. If the business did decide that invoices depend on pay, `payroll` would get a line of its
own, as `customers` has, and `billing` would name it.

```sh
warp check
```

```text stdout
src/areas/billing/index.ts:2 [import-outside-reach] src/areas/billing/index.ts (area src/areas/billing) imports src/areas/payroll/index.ts (area src/areas/payroll), which is outside billing's reach. Move the code that needs it into a module that may import it, or pass the dependency in. If the dependency is intended, add everyOtherArea to project.areas.billing.dependencies (warp.yaml:6). (+3 more in reach)

By rule and module:
  import-outside-reach  src/areas/billing  1

Rule docs:
- import-outside-reach: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/import-outside-reach/README.md

1 finding
```
