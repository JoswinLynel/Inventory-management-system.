# Stockroom

Stock system for OoberKids Republic: find items on the shelves, pack for parties, count stock, manage logins, and export the workbook.

## Try it on your computer

Needs Node 20 or newer.

    npm install
    npm start

Open http://localhost:3000 and create the first admin login. If `seed/` is there, the catalogue (135 items, 86 pictures) loads by itself. Data is kept in the `data` folder.

## Put it online (Vercel)

1. Keep this repository **private** once `seed/` is in it. That folder holds the stock list and photos of the stockroom. Without it the app still runs, with an empty stockroom.
2. In Vercel choose **Add New > Project** and import the repository.
3. Before deploying, add an environment variable `SETUP_CODE` with a code only you know. It protects the first-time setup screen.
4. Open the project's **Storage** tab, create a **Neon Postgres** database in London and connect it. Vercel fills in `DATABASE_URL`.
5. Deploy (or redeploy), open the site, enter the setup code and create Cecilia's admin login.

Supabase also works: set `DATABASE_URL` to its pooled connection string, and `DB_SSL_NO_VERIFY=1` because Supabase uses its own certificate.

## Good to know

- **Logins** Passwords are stored scrambled (scrypt) and can't be read back, not even by an admin. Set a new one in People instead. Five wrong tries lock that login for 5 minutes.
- **Permissions** are checked on the server for every action. The list is in `shared/permissions.js`.
- **Google Sheets** Settings > Google Sheets link gives a formula that keeps a sheet up to date. Anyone with the link can read the stock list.
- **Backups** The exported workbook is a readable copy of all stock and box pictures. Neon also keeps its own history.

## Where things are

| Folder | What it holds |
| --- | --- |
| `shared/` | The rules: permissions, places, and everything a login can do |
| `server/`, `api/` | The web server and database |
| `src/` | The screens. `src/export.js` builds the workbook |
| `seed/` | The starting catalogue, taken from the workbook |
| `test/` | Checks for the rules: `npm test` (needs `seed/`) |
