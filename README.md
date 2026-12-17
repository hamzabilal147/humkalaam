# Humkalaam — artist manager

A private phone app for managing artists who register for **Humkalaam with Hamza**.
It reads your Google Form responses, lets you message artists on WhatsApp from templates,
and tracks status and follow-ups. The Google Sheet stays the database.

**How it fits together**

```
Phone app (this repository, on GitHub Pages)
      │  HTTPS POST + secret token
      ▼
Apps Script web app (apps-script/Code.gs, runs as you)
      │
      ▼
Your Google Sheet: Form Responses 1 + Artist ID · Tracking · Contact Log · Templates
```

There is no artist data, token, Sheet ID or API URL in this repository. Those live only in
your Google account and on your phone, so it is safe for the repository to be public.

---

## 1. Paste and deploy the Apps Script

1. Open the Google Sheet your form writes to.
2. **Extensions → Apps Script**. A new tab opens.
3. In `Code.gs`, select everything and delete it. Open `apps-script/Code.gs` from this
   repository (click the file, then **Copy raw file**, the copy icon at the top right),
   paste it into the editor and press **Ctrl + S**.
4. Click the gear icon (**Project Settings**). Under **Time zone**, choose
   **(GMT+05:30) India Standard Time**.

## 2. Run the one-time setup (tabs, IDs, token)

1. Go back to the Google Sheet tab and **reload the page**. A **Humkalaam** menu appears
   next to Help after a few seconds.
2. **Humkalaam → 1. Run setup.**
3. Google asks for permission the first time. Click **Continue**, choose your account,
   then **Advanced → Go to (project name) (unsafe) → Allow**. You see the "unsafe" warning
   because Google hasn't reviewed the script. You wrote it, and it only touches this Sheet.
4. Run **Humkalaam → 1. Run setup** again if it stopped at the permission screen. You will
   see "Setup complete", along with the number of Artist IDs it gave to existing rows.

What setup does:
- adds an **Artist ID** column at the far right of the responses tab (HWA-0001, HWA-0002…)
- creates the **Tracking**, **Contact Log** and **Templates** tabs
- seeds 10 message templates
- installs the trigger that gives every new form response its ID
- creates your secret token

Don't rename the tabs, the **Artist ID** header, or the column headers in the new tabs.
Don't sort the responses tab by hand. The app joins everything by Artist ID, so sorting
wouldn't break anything, but there's no need to do it.

**Your token:** **Humkalaam → 2. Show API token.** Keep that dialog open for step 3.

## 3. Deploy the web app (gives you the API URL)

1. In the Apps Script tab: **Deploy → New deployment**.
2. Click the gear next to "Select type" and choose **Web app**.
3. Set **Execute as: Me** and **Who has access: Anyone**. "Anyone" is needed so your
   phone can reach the script without a Google sign-in. The token is what keeps everyone
   else out.
4. Click **Deploy** and copy the **Web app URL**. It ends in `/exec`.

## 4. Turn on GitHub Pages

1. In this repository on GitHub: **Settings → Pages** (left menu).
2. Under **Build and deployment → Source**, choose **Deploy from a branch**.
3. **Branch:** `main`, folder **/ (root)**, then **Save**.
4. Wait 1–2 minutes and reload the page. It shows "Your site is live at
   `https://<your-username>.github.io/<repository-name>/`".

## 5. Install the app on your Android phone

1. Open the site address in **Chrome** on your phone.
2. The setup screen appears. Paste the **Web app URL** and the **API token**, then tap
   **Test and save**. Tip: to copy the URL and token from the computer to your phone,
   send them to yourself in a private chat, then delete the message.
3. Once you see the dashboard: Chrome menu **⋮ → Add to Home screen → Install** (on some
   phones it says **Install app**).
4. Open **Humkalaam** from the home screen. It opens full screen with its own icon.
5. In the app, open **Settings** and fill in the studio address or map link and the
   WhatsApp Community link. The templates use them.

## Using the app

- **Dashboard:** counts, follow-ups due (overdue first), new registrations.
- **Artists:** search by name, pen name, city or phone. Filter by status, category,
  language and city. Sort by newest or by follow-up date.
- **Artist:** WhatsApp / Call / Email, tracking (status, interest, next follow-up,
  notes), contact history and every form answer.
- **WhatsApp:** pick a template, fill in the date, time or link if it asks for them, edit
  the text, then tap **Open in WhatsApp** and press send there. When you come back to the
  app, it offers **Yes, log it** (one tap) or **Add details**.
- **Refresh:** the button at the top right, or pull down from the top of a screen. Data
  also reloads when you open the app.
- **Offline:** you can still read the last loaded data, and a banner shows when it was
  last updated. Saving needs a connection. If you're offline the app says so and keeps
  what you typed.

**Phone numbers.** Spaces, dashes, brackets and `+` are removed. If 10 digits remain, 91
is added in front. Numbers like `0XXXXXXXXXX` (11 digits) have the leading 0 removed, and
the artist screen says so. Numbers that still look wrong are flagged, and the WhatsApp
button is disabled for them.

**Category and language** come from the free-text question "Language(s) and Literary
Form(s)" by keyword. For example, "ghazal" gives Ghazal and "हिंदी" gives Hindi. An
artist can have several. Anything unmatched shows as **Other**.

**Logging a contact** adds a row to Contact Log, updates Last contacted and Follow-up
count, and changes the status like this:
- The first contact with a **New** artist makes them **Contacted**.
- The outcomes Interested, Not interested, Invited, Confirmed and Recorded set that
  status.
- Other outcomes leave the status as it is.

The log screen shows the change before you save.

## 6. Updating the app after future changes

**Website files** (anything except `apps-script/`):
1. Change the version in **both** `sw.js` (`CACHE_VERSION = 'humkalaam-v1.0.1'`) and
   `js/version.js` (`APP_VERSION = '1.0.1'`). If you skip this, phones keep showing the
   old version.
2. Commit to `main`. GitHub Pages updates in 1–2 minutes.
3. On the phone, open the app. A bar says **"A new version of the app is ready" → Reload**.
   You can also check from **Settings → Check for update**.

**Apps Script** (`apps-script/Code.gs`):
1. Paste the new code into the Apps Script editor and save.
2. **Deploy → Manage deployments →** pencil icon **→ Version: New version → Deploy.**
   This keeps the **same URL**. Don't use "New deployment", which creates a new URL.

**New token** (for example, if the phone is lost): **Humkalaam → Create a new token**,
then enter it in the app under **Settings → Change connection**.

## 7. Troubleshooting

| What you see | Likely cause | What to do |
|---|---|---|
| "Token rejected" | Token copied wrongly, or a new token was created | Sheet → Humkalaam → Show API token, then paste it again (Settings → Change connection) |
| "Could not reach the Apps Script" | Wrong URL (not the `/exec` one), access not set to **Anyone**, or no internet | Deploy → Manage deployments: check **Who has access: Anyone** and copy the URL again |
| "The server did not send app data" | Deployment requires sign-in, or the URL is from a test deployment | Use the **Web app URL** from Manage deployments, with access set to **Anyone** |
| Changes to Code.gs have no effect | Deployment still on the old version | Manage deployments → pencil → **New version** → Deploy |
| New registration has no Artist ID | Trigger not installed | Run **Humkalaam → 1. Run setup** again. The app also gives missing IDs on every refresh |
| No Humkalaam menu in the Sheet | Page not reloaded after pasting the script | Reload the Sheet and wait ~10 seconds |
| No "Install app" in Chrome | Site not fully loaded once, or not on HTTPS | Open the github.io address in Chrome, wait for the dashboard, then try **⋮ → Add to Home screen** |
| App still shows the old version | `CACHE_VERSION` not changed | Change it in `sw.js` and `js/version.js`, then commit |
| Urdu / Hindi / Punjabi names look plain | Fonts not downloaded yet | Open the app once while online. The fonts are then saved for offline use |
| Error mentions "Responses tab not found" | Form unlinked from the Sheet | Set `RESPONSES_SHEET_FALLBACK` at the top of Code.gs to the tab name |

## Files

| Path | What it is |
|---|---|
| `index.html`, `css/`, `js/` | The app (plain HTML/CSS/JavaScript modules, no build step) |
| `js/logic.js` | Phone numbers, templates, filters, dates (the tested part) |
| `manifest.webmanifest`, `icons/` | App name, icon, install settings |
| `sw.js` | Service worker: offline app shell, update handling |
| `apps-script/Code.gs` | The Google Sheet API, ID trigger, backfill, setup, seed templates |
| `tests/logic.test.mjs` | Tests with fictional data: `node --test tests/logic.test.mjs` |
