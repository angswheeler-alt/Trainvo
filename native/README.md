# Trainvo for iPhone and iPad: complete Mac guide

Everything for the App Store version is already in this folder. Nothing here needs to be coded on the Mac. You only install the tools, build, test and upload. Follow the steps in order.

The App Store listing text, privacy answers, review notes and demo login are in the doc **Trainvo App Store listing** in Claude.

---

## What the iPhone app adds to the website

- Workout reminders on days with something planned
- Rest timer alarm that goes off with the phone locked
- Apple Health: saves your own finished workouts as Strength Training (write only)
- Haptics when you log a set and when a timer ends
- Native barcode scanner, and voice food logging
- Share sheet for Excel exports, backups and workout images
- Works fully offline, since the web app is bundled inside

---

## Part 1: Accounts (do first)

1. **Apple ID** with two-factor authentication on. A free Apple ID is enough to test on your own iPhone.
2. **Apple Developer Program** ($99 a year, sign up as yourself) at developer.apple.com/programs. Only needed to upload to the App Store and to use TestFlight. Approval can take a day or two, so start early.

## Part 2: Install the tools (about 30 to 60 minutes, mostly downloading)

1. **Xcode** from the Mac App Store. Open it once, accept the license and let it install the iOS components.
2. **Node.js 24 or newer** from nodejs.org (click the LTS download).
3. Open **Terminal** and check both work:
   ```
   node -v
   xcode-select -p
   ```
   `node -v` should print v24 or higher. If `xcode-select` complains, run `xcode-select --install`.

## Part 3: Get Trainvo and build it

In Terminal, one line at a time:
```
git clone https://github.com/angswheeler-alt/Trainvo.git
cd Trainvo/native
npm install
npm run sync
npm run open
```
- If `git` asks to install developer tools, say yes, then run the line again.
- If GitHub asks you to sign in, use your GitHub account (or download the ZIP from the repo page and unzip it instead of `git clone`).
- `sync` copies the latest web app into the iPhone project. `open` opens it in Xcode.

## Part 4: Set up signing in Xcode

1. In the left sidebar click **App** (the blue icon at the top), then the **App** target, then **Signing & Capabilities**.
2. Tick **Automatically manage signing** and pick your **Team** (your Apple ID or developer account).
3. **Bundle Identifier** should be `app.trainvo`. If Xcode says it's taken, use `app.trainvo.samuel` and tell Claude.
4. Check **HealthKit** is listed. If not, click **+ Capability** and add **HealthKit**.

## Part 5: Run it on your iPhone

1. Plug your iPhone into the Mac and tap **Trust** on the phone.
2. Pick your iPhone at the top of the Xcode window and press **▶**.
3. The first time, the phone asks you to turn on **Developer Mode** (Settings → Privacy & Security → Developer Mode), then restarts.
4. If the phone says "Untrusted Developer": Settings → General → VPN & Device Management → your Apple ID → Trust.

If Xcode shows a red error, take a screenshot and send it to Claude. The Apple Health plugin (`App/CapacitorView.swift`) is the part most likely to need a small fix, since it was written without a Mac.

## Part 6: Test checklist on the phone

- [ ] Sign in as a trainer, and as a client (name + PIN)
- [ ] Sign in with the **demo account** from the listing doc (Apple's reviewer will use it)
- [ ] Menu → **Workout reminders** on, plan a workout for tomorrow
- [ ] Start a workout, set a **rest timer**, tick a set, lock the phone: the alarm should go off
- [ ] Menu → **Save workouts to Apple Health** on, finish a workout on the **Me** tab, check the Health app (Browse → Activity → Workouts)
- [ ] Nutrition → Add food → **Scan** a barcode
- [ ] Nutrition → Add food → **Voice**, say "two eggs and a banana"
- [ ] Download a backup: the share sheet should open
- [ ] Add a progress photo, send a message, finish a workout and tap **Share image**

## Part 7: Upload to the App Store (needs the $99 account)

1. Go to **appstoreconnect.apple.com** → Apps → **+** → New App. Platform iOS, name **Trainvo: Personal Trainer Log**, bundle ID `app.trainvo`, SKU `trainvo-ios`.
2. In Xcode choose **Any iOS Device** as the destination, then **Product → Archive**.
3. When the Organizer opens: **Distribute App → App Store Connect → Upload**.
4. After processing (usually under an hour) the build appears under **TestFlight**. Install the TestFlight app on your phone and test it there. Invite a few trainers if you like.
5. Fill in the listing, App Privacy answers, screenshots and App Review notes from the listing doc, attach the build and **Submit for Review**.

## Part 8: Updating the app later

Website changes go live at trainvo.app right away. The App Store app only gets them in a new build:
```
cd Trainvo
git pull
cd native
npm install
npm run sync
```
Then in Xcode raise the **Build** number (App target → General), Archive and upload again.

## Still to build (with Claude, once Xcode runs)

- **Lock screen workout display** (Live Activity and Dynamic Island showing the workout clock and rest timer) and **Home Screen widgets**. These need a new Widget Extension target added in Xcode, so Claude will walk you through it step by step.
- **Push notifications for messages** (so clients get a notification when you message them). Needs a push key from your developer account.
- **Photo food logging** (later, after reviews). Needs a paid AI service.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `npm: command not found` | Node.js isn't installed. Install it from nodejs.org, then open a new Terminal window. |
| `npm run sync` fails mentioning Node version | Install Node.js 24 or newer. |
| Xcode: "No account for team" | Xcode → Settings → Accounts → + → sign in with your Apple ID. |
| Xcode: "Failed to register bundle identifier" | Change the Bundle Identifier to `app.trainvo.samuel`. |
| Package errors in Xcode | File → Packages → Reset Package Caches, then build again. |
| App shows an old version | Run `npm run sync` again, then ▶ in Xcode. |
