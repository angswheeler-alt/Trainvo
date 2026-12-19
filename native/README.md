# Trainvo for iPhone and iPad

This folder turns the Trainvo web app into an App Store app with Capacitor. The app ships with the web app inside it, so it opens instantly and works offline. On top of the website it adds:

- **Workout reminders**: a notification at a chosen time on days with something planned
- **Rest timer alarm**: goes off even when the phone is locked or the app is in the background
- **Apple Health**: saves your own finished workouts as Strength Training (write only, never reads)
- **Haptics** when you log a set and when a timer ends
- **Native barcode scanner** for food
- **Share sheet** for Excel exports and backups

The website at trainvo.app is unchanged. All of this only switches on inside the app.

## One-time setup on your Mac

1. Install **Xcode** from the Mac App Store, open it once and let it install the iOS components.
2. Install **Node.js 24 or newer** from nodejs.org (Capacitor 9 needs it).
3. Get the code: `git clone https://github.com/angswheeler-alt/Trainvo.git` (or Code → Download ZIP on GitHub).
4. In Terminal:
   ```
   cd Trainvo/native
   npm install
   npm run sync
   npm run open
   ```
   `sync` copies the latest web app into the iPhone project. `open` opens it in Xcode.

## In Xcode

1. Click **App** in the left sidebar, then the **App** target, then **Signing & Capabilities**.
2. Under **Team**, pick your Apple Developer account. Bundle Identifier should be `app.trainvo`.
3. Check that **HealthKit** is listed. If it isn't, click **+ Capability** and add **HealthKit**.
4. Plug in your iPhone, pick it at the top of the window and press ▶. The first time, the iPhone asks you to turn on Developer Mode (Settings → Privacy & Security).

## Test on your phone before uploading

- Sign in as a trainer and as a client.
- Turn on **Workout reminders** in the menu and plan a workout for tomorrow.
- Start a workout, set a rest timer, log a set, then lock the phone. The alarm should go off.
- Turn on **Save workouts to Apple Health** in the menu, finish a workout on the **Me** tab and check the Health app (Browse → Activity → Workouts).
- Scan a food barcode, and download a backup (it should open the share sheet).

## Upload to the App Store

1. In App Store Connect (appstoreconnect.apple.com): **Apps → + → New App**. Platform iOS, name **Trainvo**, bundle ID `app.trainvo`, SKU `trainvo-ios`.
2. In Xcode: choose **Any iOS Device** as the destination, then **Product → Archive**.
3. When the Organizer opens: **Distribute App → App Store Connect → Upload**.
4. The build shows up in App Store Connect under **TestFlight** after processing (usually under an hour). Invite yourself and a few trainers to test it.
5. Fill in the listing, privacy answers and review notes (see the Trainvo App Store listing doc), attach the build and **Submit for Review**.

## Updating the app later

Changes to the website go live on trainvo.app right away. The App Store app only gets them in a new release:

1. `cd native && npm run sync`
2. In Xcode, raise the **Build** number (and **Version** for bigger releases) on the App target's General tab.
3. Archive and upload again, then submit the new version.
