<p align="center">
  <img src="docs/images/hero.webp" alt="Stockroom on a laptop and a phone: a dashboard with drawn shelving, and a packing list being ticked off" width="100%">
</p>

<p align="center">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-27d3b0?style=flat-square&labelColor=131517">
  <img alt="Node 20 or newer" src="https://img.shields.io/badge/Node-20%2B-27d3b0?style=flat-square&labelColor=131517">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/Database-PostgreSQL-4f7cff?style=flat-square&labelColor=131517">
  <img alt="Vercel" src="https://img.shields.io/badge/Hosting-Vercel-9aa4b2?style=flat-square&labelColor=131517">
  <img alt="17 rule tests" src="https://img.shields.io/badge/Rule_tests-17-d9a566?style=flat-square&labelColor=131517">
</p>

# Stockroom

**An inventory system for a real stockroom, where things live in boxes, on shelves, on walls.**

Stockroom answers three questions quickly: *do we have it, where is it, and has it been packed?* The admin manages everything and decides what each person may do. The team finds things and packs them, from a phone, standing in front of the shelves.

It was built for OoberKids Republic, which runs children's birthday parties, clubs and camps from one busy stockroom.

> All names, stock and pictures shown here are samples.

| | |
|---|---|
| **For the team** | Search that forgives typos, a map that lights up the right shelf, packing lists in walking order |
| **For the admin** | A login for each person, 12 permissions to switch on or off, a record of who did what |
| **For the office** | One button exports the whole stockroom as a finished workbook, pictures included |

**Contents:** [Tour](#a-tour) · [Logins and permissions](#logins-and-permissions) · [Packing and stock numbers](#how-packing-changes-the-stock) · [Get started](#get-started) · [Put it online](#put-it-online) · [How it works](#how-it-works) · [Security](#security) · [Problems and answers](#problems-and-answers)

---

## A tour

### Find anything in seconds

Type a few letters from anywhere in the app. Search looks at names, box labels, shelves, categories and notes, and it still finds *magnets* when someone types *magnts*. Every item opens with its picture, its count and its exact place on the shelving.

<img src="docs/images/phones.webp" alt="Four phone screens: the dashboard, a misspelt search that finds magnets, the item with its shelf highlighted, and a packing list" width="100%">

### Shelves drawn like the real ones

Each wall is drawn in the colour of its own shelving, with a crate for every box. Tap a shelf to see what's on it. Crates turn amber when a label needs checking.

<img src="docs/images/shelves.webp" alt="Wall B drawn in blue with shelf B2 left selected, and its two boxes listed beside it" width="100%">

### Every box has a picture

Browse the stock as a list or as pictures, and filter by wall, category, status, low stock or missing picture. Pictures can be taken with a phone and are shrunk before they are sent.

<img src="docs/images/stock-grid.webp" alt="Stock shown as a grid of box pictures, each with its shelf code" width="100%">

### Pack for a party without walking in circles

Save what each experiment needs once, under Experiments, with each amount for one group or for the whole party. Then make a list, type the number of children and choose the experiments: groups of three are worked out and the amounts multiplied. The team packs experiment by experiment; a list without experiments goes shelf by shelf. The app warns when there isn't enough in stock, and shows who ticked off each line.

<img src="docs/images/packing.webp" alt="A packing list for a birthday party with three of eight lines ticked" width="100%">

### Count one wall at a time

Type a number, press Enter, move on to the next. Anyone allowed to count can do the first count, and a second person verifies it.

<img src="docs/images/count.webp" alt="The counting screen with a progress bar and number boxes" width="100%">

### See who did what

The activity page records logins, failed logins, the device used, and changes to stock, pictures, lists and people.

<img src="docs/images/activity.webp" alt="The activity page listing logins and changes by person" width="100%">

### Export the whole stockroom

**Export sheet** sits at the top right of the dashboard. It builds a finished Excel workbook from what is in the app at that moment: a guide, one tab per wall, the master inventory with dropdowns and filters, and every box picture. It also opens in Google Sheets.

<img src="docs/images/sheet.webp" alt="The exported workbook: the master inventory tab and the box photos tab" width="100%">

### And the rest

<table>
  <tr>
    <td width="50%"><img src="docs/images/labels.webp" alt="Printable box labels with QR codes"><br><b>QR labels.</b> Print a label for each box. Scanning it opens that box in the app.</td>
    <td width="50%"><img src="docs/images/problems.webp" alt="A reported problem waiting to be sorted"><br><b>Problem reports.</b> Can't find it, running low, damaged, or in the wrong place. The admin marks it sorted.</td>
  </tr>
  <tr>
    <td><img src="docs/images/settings.webp" alt="Settings for walls, lockers, categories, Google Sheets, backup and the bin"><br><b>Settings.</b> Add walls, lockers and categories, restore removed items, and save a full backup.</td>
    <td><img src="docs/images/dashboard-light.webp" alt="The dashboard in its light version"><br><b>Light or dark.</b> Each person picks what suits their screen.</td>
  </tr>
</table>

---

## Logins and permissions

The login page has two sides, **Team** and **Admin**. The dashboard then greets people by name and time of day.

<img src="docs/images/login.webp" alt="The login page with Team and Admin side by side" width="100%">

- **Admins** can do everything, including managing people.
- **Team** logins can always search, look at pictures and use the shelf map. Everything else is switched on person by person.
- **Shared logins** suit a group. Nobody using one can change its password.

<img src="docs/images/permissions.webp" alt="Creating a login, with four presets and a switch for each permission" width="100%">

Four presets give a starting point, and each switch can then be changed:

| Permission | Look only | Packer | Stock helper | Everything |
|---|:---:|:---:|:---:|:---:|
| Add new items | | | ✅ | ✅ |
| Edit item details | | | | ✅ |
| Update quantities and status | | | ✅ | ✅ |
| Move items and boxes | | | | ✅ |
| Remove items | | | | ✅ |
| Add pictures | | | ✅ | ✅ |
| Replace pictures and edit captions | | | | ✅ |
| Remove pictures | | | | ✅ |
| Tick off packing lists | | ✅ | ✅ | ✅ |
| Create and edit packing lists | | | | ✅ |
| Report problems | ✅ | ✅ | ✅ | ✅ |
| Export the sheet | | | | ✅ |

Managing people, reading the activity page, changing settings and restoring from the bin are for admins only.

---

## How packing changes the stock

```mermaid
flowchart LR
    A([Make a list]) --> B["Tick lines off<br>shelf by shelf"]
    B --> C{Finish packing}
    C -->|counted items| D[Taken off the stock]
    C -->|uncounted items| E[Left as they are]
    D --> F([Out at the party])
    E --> F
    F --> G["Bring back:<br>say what returned"]
    G --> H([Added back to the stock])
```

For example, there are 40 balloons. A list takes 15, leaving 25. After the party 10 come back, so the stock reads 35.

- A list can't be finished twice, and no more can come back than went out.
- Packing never puts a number on an item that hasn't been counted.
- An item with a low-stock level shows as *running low* once it reaches it.

| Status | Meaning |
|---|---|
| **To count** | Nobody has counted it yet |
| **Counted** | One person has counted it |
| **Verified** | A second person has agreed. An admin may also verify their own count |
| **Check label** | The label is missing, unclear or used twice |

### Shelf codes

| Code | Place |
|---|---|
| `A4L` | Wall **A**, shelf **4** from the top, **left** side |
| `B0R` | Wall **B**, the extra shelf **0** above shelf 1, **right** side |
| `CXR` | Wall **C**, right side, shelf not confirmed yet |
| `Locker 2` | A locker, which has no shelves |

---

## Get started

You need [Node.js](https://nodejs.org) 20 or newer. There is no database to install.

```bash
git clone <this repository> stockroom
cd stockroom
npm install
npm start
```

Open **http://localhost:3000** and create the first admin login. The stockroom starts empty.

**Want to look around first?** On the dashboard, find **Load your stock list** and choose [`docs/sample-stockroom.json`](docs/sample-stockroom.json). It fills the app with the sample stock from the pictures above.

On your own computer everything is kept in a `data` folder. Delete that folder to start again.

| Command | What it does |
|---|---|
| `npm start` | Builds the app and runs it on port 3000 |
| `npm run dev` | Runs the screens with live reload. Keep `npm run serve` going beside it |
| `npm run build` | Builds the screens into `dist/` |
| `npm test` | Checks the rules (see [Tests](#tests)) |

---

## Put it online

The app is set up for [Vercel](https://vercel.com), with a [Neon](https://neon.tech) Postgres database.

1. In Vercel, choose **Add New > Project** and import this repository. The settings are already in `vercel.json`.
2. Open the project's **Storage** tab, create a **Neon** database in London, and connect it to the project. This adds the database address for you.
3. Under **Settings > Environment Variables**, add `SETUP_CODE` with a code only you know. It stops a stranger from creating the first admin login.
4. Redeploy, open the site, enter the setup code and create the admin login.
5. On the dashboard, find **Load your stock list** and choose your backup file.

| Variable | Needed | What it is for |
|---|---|---|
| `DATABASE_URL` | Online | The Postgres address. `POSTGRES_URL` works too, with or without a prefix |
| `SETUP_CODE` | Online | Protects the first-time setup screen |
| `DB_SSL_NO_VERIFY` | Rarely | Set to `1` for a database with its own certificate, such as Supabase |
| `PORT` | No | The port for local use. The default is 3000 |

> [!IMPORTANT]
> Keep real stock lists, photos and backup files out of a public repository. The `.gitignore` already skips `seed/`, `data/` and `.json` files with `backup` in the name.

### Keep a Google Sheet up to date

In **Settings > Google Sheets link**, switch the link on and paste the formula into cell A1 of a Google Sheet. The stock list then refreshes by itself, about once an hour. Anyone who has the link can read the list, so share it with care. Switching it off, or making a new one, stops the old link.

### Backups

**Settings > Backup** saves every item, place and picture in one file. It loads into an empty stockroom, which is also how to move to a new one. Logins and packing lists are not included.

---

## How it works

```mermaid
flowchart TB
    subgraph B["Browser"]
        UI["Screens (src/)"]
        X["Workbook builder (src/export.js)"]
    end
    subgraph S["Server"]
        API["Requests, cookies, pictures (server/app.js)"]
        CORE["The rules (shared/core.js)"]
        DB["Storage (server/db.js)"]
    end
    PG[("Postgres")]
    GS["Google Sheets"]
    UI -->|one action| API
    API --> CORE
    CORE --> DB
    DB --> PG
    API -->|fresh view of the stockroom| UI
    UI --> X
    X --> F["Excel workbook"]
    GS -->|private link| API
```

- **The rules live in one place.** Everything a login can do is in `shared/core.js`, and it knows nothing about web pages or databases. The same rules run online, on a laptop and in the tests.
- **Every change is all or nothing.** If one step fails, none of it is saved.
- **Changes take turns.** Ten people taking one from the same box at the same moment take exactly ten.
- **Two people editing the same item** can't overwrite each other. The second one is told who changed it.
- **Screens stay current.** Each action returns a fresh view, and open screens check again every 30 seconds.

### What is stored

Everything is in Postgres: records in one table, picture files in another.

| Records | Hold |
|---|---|
| `items` | Name, box, place, quantity, low-stock level, category, status, notes, main picture |
| `photos` | Which boxes a picture shows, its number and caption |
| `lists` | Packing lists and experiments (`template: true`), with who ticked what |
| `problems` | Reports, and who sorted them |
| `users`, `sessions` | Logins, permissions, and where people are logged in |
| `throttle` | Recent wrong passwords, to slow down guessing |
| `activity` | The record of logins and changes |
| `settings` | Walls, lockers, categories and the Google Sheets link |

### Where things are

```text
api/              Entry point for Vercel
server/           Web server and database
  app.js            Requests, cookies, passwords, pictures, Google Sheets link
  db.js             Postgres, or a built-in database for local use
  local.js          Runs the app on your own computer
shared/           Used by both the server and the screens
  core.js           Every action, with its checks
  permissions.js    The 12 permissions and the presets
  places.js         Walls, shelves and lockers
src/              The screens
  export.js         Builds the workbook
  pages/            Dashboard, stock, shelves, packing, counting, admin
docs/             Sample stock and the pictures on this page
test/             Checks for the rules
```

**Built with** React, Vite, Node.js, PostgreSQL, ExcelJS, Lucide icons and the Onest typeface.

### Tests

The 17 tests cover the rules, most of them through the real server. Among other things they check that:

- nothing can be read without a login, and a look-only login can change nothing
- someone allowed to add can't remove
- counts made at the same moment all land
- packing never takes or returns the wrong number
- switching a login off ends it at once

They use the built-in database by default. Set `TEST_DATABASE_URL` to run them on a Postgres server. They need the private stock file in `seed/`, which is not in this repository.

---

## Security

- **Passwords** are stored scrambled with scrypt, each with its own salt. Nobody can read them back, admins included.
- **Permissions** are checked on the server for every action. Hiding a button is only a courtesy.
- **Guessing** a password five times blocks more tries at that login, from the same connection, for five minutes. Failed tries are on record.
- **Logins** last seven days from the last visit. Changing a password or switching a login off ends its other sessions.
- **Cookies** can't be read by scripts, and other websites can't act with someone's login.
- **Pictures** are only shown to people who are logged in. Uploads are checked to be JPEG, PNG or WebP files.
- **Removed items** go to a bin. Only an admin can restore them or delete them for good.

---

## Problems and answers

<details>
<summary><b>"No database is connected yet"</b></summary>
<br>
The app is online but has no database address. Connect a database in Vercel under <b>Storage</b>, then redeploy.
</details>

<details>
<summary><b>"Set a SETUP_CODE on the server first"</b></summary>
<br>
Add the <code>SETUP_CODE</code> environment variable in Vercel and redeploy. It is only used once, to create the first admin.
</details>

<details>
<summary><b>"This is a team login" or "This is an admin login"</b></summary>
<br>
The password was right, but the wrong side was chosen on the login page. Switch between <b>Team</b> and <b>Admin</b>.
</details>

<details>
<summary><b>Someone forgot their password</b></summary>
<br>
An admin opens <b>People</b>, edits that login and sets a new one. They can also be made to choose their own when they next log in.
</details>

<details>
<summary><b>Some pictures didn't load from a backup</b></summary>
<br>
Choose the same file again. It carries on with the pictures that are missing.
</details>

<details>
<summary><b>A wall or category can't be removed</b></summary>
<br>
It still has items in it. Move them first. This stops stock from ending up nowhere.
</details>
