# Demo script: 2 minutes

Every step below was run in a browser at 390 by 844 against the Vite dev server (`npm run dev`) and the map-first volunteer screen. The screenshots in `docs/screenshots/demo-step-*.png` were taken during that run.

## Before you start

- Run `npm run dev` and open `http://localhost:5173/#volunteer` on a phone or a 390 px wide window. The phone needs network access for the map tiles.
- Do the reset step (end of this file) so the device starts clean.
- The date does not matter. The "Heavy, with rough weather" sample level is scored as a fall night in any month, and the screen says so with the badge "Sample weather and season". The real risk rules still follow the research season dates (about 15 March to 5 June and 15 August to 30 November). Every step was run in a 390 by 844 browser with the clock set to 2 December 2026 and again to 1 July 2026. The results were the same, apart from the slot times (5:29 to 7:30 AM in December, 3:49 to 5:50 AM in July).
- Weather for tonight comes live from weather.gov. If it is slow or down, the app says "Weather unavailable" and still works. Step 2 replaces it with sample weather anyway.
- The night summary (risk word with a dot, date, first reason and **Night details**) is a white pill floating over the top of the map at 390 px, with the map below it and a bottom sheet called **Routes** holding route cards only. At 1280 px the summary sits centred in the header and the route cards sit in a white panel floating on the left of the map (`hero-volunteer-1280px.png`). The app is light by default and switches to the dark navy theme when the device is set to dark (`hero-dark-volunteer-390px.png`). The steps below use the 390 px screen.

## Steps

### 1. Volunteer sees tonight (0:00 to 0:20)

Open `#volunteer`. Show `hero-volunteer-390px.png` if the screen is not shared.

Expect: the night summary pill over the map with the risk word and its dot (**Low** on a normal December night), the date, one reason cut to one line, and **Night details**. Under it a pale map with three white pins, for example "Low · 1 open", each with a small dot for the level. The Evanston lakefront pin is a dark filled pill because it is selected. The sheet at the bottom shows only the Evanston lakefront row.

Say: "This is Layover. A volunteer opens it and sees tonight's risk as one word, low, elevated or high, and a map of the patrol routes. Each pin says how risky the route is and whether a slot is open."

Screenshot: `demo-step-1-tonight.png`.

### 2. Make tonight high (0:20 to 0:35)

Tap **Night details**. In the **Sample migration level** menu, choose **Heavy, with rough weather**. Close it with **Escape**, by tapping **Night details** again, or by tapping outside it. The night picker (**Change night**) is in the same panel.

Expect: the summary changes to **High**, with "Heavy bird migration is expected tonight." The pins read **High · 1 open**, **Elevated · 2 open** and **Elevated**. One quiet line under the header says "Sample data: routes, slots and people are invented." and covers the sample items on the screen. The badge "Sample weather and season" is inside Night details.

Say: "We have no live migration forecast here, so I am setting a sample level to show a bad night. It is labelled as sample data."

Screenshot: `demo-step-2-high-night.png`.

### 3. Pick a route, then claim a slot (0:35 to 1:05)

Tap the **Elevated · 2 open** pin. The map moves to that route and draws its path, the sheet rises to half height and shows the Lakefront south row with its **Claim slot** button. At half height the map keeps at least 40 percent of the screen, so the selected pin stays on the map and clear of the OpenStreetMap credit. Tap the route name **Evanston lakefront** in the sheet to go back to it. (After a pin tap the map zooms to that route and the other pins are off screen, so use the route names in the sheet to change route.)

Tap the amber **Claim slot** on Evanston lakefront. The first time, a **Your name** field opens in the row. Type a name, for example `Sam`, and tap **Claim slot** again.

Expect: the sheet is at half height from the moment the name field opens, and stays there after the claim. The pin reads **High · Claimed**. **My boarding passes** opens at the top of the sheet with the route, date and time, start point and the line "Look and report. Do not touch birds. Tell a trained member of your group." The other pins now read **Elevated · Full** and **Elevated**. Lakefront south says Full because this volunteer already holds a slot in the same time window.

Say: "Tap a pin or a route name to choose a route. One tap to claim. The first time it asks for a name, never again after that. The pass tells volunteers to look and report. Only trained members of the group handle birds."

Screenshots: `demo-step-3a-select-pin.png`, `demo-step-3-name-step.png`, `demo-step-4-claimed.png`.

### 4. Coordinator sees the gaps (1:05 to 1:25)

Tap **Organization**. The night level stays the same.

Expect: **Coverage gaps** lists Evanston lakefront (1 more needed) and Lakefront south (2 more needed), and a line "Tonight is rated high. Extra patrol for Evanston lakefront, 5:29 to 7:30 AM." with **Post extra patrol**. The times depend on the date.

Say: "The coordinator sees which routes and windows still have no one. This is the same slot list, seen from the other side."

Screenshot: `demo-step-5-org-gaps.png`. Wide version: `hero-org-gaps-1280px.png`.

### 5. Post an extra patrol (1:25 to 1:35)

Tap **Post extra patrol**.

Expect: "Posted. Extra patrol for Evanston lakefront is open to volunteers." and a new **Extra patrol** slot, 0 of 2 filled, under Evanston lakefront.

Say: "On a high night the app suggests one more patrol. One tap posts it. The coordinator can still edit it."

Screenshot: `demo-step-6-posted.png`.

### 6. Volunteer sees it on the map screen (1:35 to 1:50)

Tap **Volunteer**. With a saved pass the sheet opens at half height and scrolls the selected route, Evanston lakefront, into view. No tap is needed.

Expect: the row lists **Extra patrol** on its own line, then 5:29 to 7:30 AM and 0 of 2 filled on one line. Under it you will see "You already have Evanston lakefront, 5:29 to 7:30 AM." because this volunteer holds a slot in the same window. A second device or a different name would see it open. The pin still reads **High · Claimed**.

Say: "The new slot shows up for volunteers right away. Layover blocks double booking in the same window."

Screenshot: `demo-step-7-volunteer-extra.png`.

### 7. Gaps shrink (optional, 1:50 to 2:00)

Tap **Organization**, open **People**, tap **Load demo claims**. Do this after step 5. Loading demo claims first fills Evanston lakefront, and the extra patrol suggestion disappears because that route has no gap left.

Expect: "Loaded 4 demo claims." Coverage gaps then lists Evanston lakefront extra patrol, Lakefront south and Lakefront south extra patrol, each 1 more needed, and invented people appear marked "Sample data".

Say: "With volunteers claiming, the gaps close. These people are invented and labelled as sample data. Everything here is stored on this device only. Sharing between devices is future work."

Screenshot: `demo-step-8-demo-claims.png`.

## Reset

Do this before each run.

1. In **Organization**, open **People** and tap **Clear demo claims**. This removes only the invented people. Your own claim, the name you typed and any slot you posted stay.
2. To clear everything this device saved, open the browser console and run:

   ```js
   ['layover.claims.v1', 'layover.slots.v1', 'layover.person.v1', 'layover.roster.v1'].forEach((key) =>
     localStorage.removeItem(key),
   );
   location.reload();
   ```

   Or clear site data for the page in the browser settings.

Expect: claims, posted slots, name and roster are gone, no **My boarding passes**, the pins read "Low · 1 open", "Low · 2 open" and "Low" again, and the three sample routes return to their starting slots (screenshot `demo-step-9-reset.png`). The sample migration level is not saved, so after any reload set it again in step 2.

## Safety and labels to mention

- Layover coordinates existing groups. It does not train people or replace a group's protocols.
- Untrained people never handle birds. The passes say to look and report.
- Risk is only low, elevated or high, with reasons. It is not a prediction of bird deaths.
- Sample data carries a visible "Sample data" label.

## Known limits

- One device. Claims, slots, name and roster live in this browser's `localStorage`. Another phone sees none of it. Sharing across devices is future work.
- The routes, slots, demo people and migration level are sample data. The risk rules were checked against one Chicago dataset and one site, so treat the levels as a demo of the idea.
- Live weather can be unavailable. The app then says so and shows what it knows. Steps 2 to 7 do not depend on it.
- The map needs network. Public OpenStreetMap tiles load from the internet, so offline the map area is grey or empty. If the map code or the tiles fail, the screen says "Could not load the map. Routes are listed below." and the route list still works, including claiming a slot (checked with the map code blocked).
- The map has three sample routes with hand-set straight-line paths. They are not surveyed patrol walks. Each pin sits at the start of its path.
- After a pin tap the map zooms to that route, so the other pins are off screen. Tap a route name in the sheet to change route, or zoom the map out.
- On a very short phone (320 by 568) the summary pill drops its reason line (it moves into **Night details**) and the map is a strip of about 80 px with one pin visible. **Claim slot** is on screen with the sheet low. Raise the sheet to half to see the other pins.
- A pin reads "Full" when no slot is open to this volunteer, which includes slots blocked by a same-window claim of their own.
- "Post extra patrol" only appears when tonight is rated high for a route with a gap. With the rough sample level that holds in any month. A real night outside migration season rarely reaches `high` for a route.
- Live building data from OpenStreetMap can fail or be rate limited. The app falls back to the saved extract and says so.
- Credits to show when asked: building data from Overture Maps Foundation (ODbL) and OpenStreetMap contributors, weather from weather.gov and Open-Meteo, collision and radar data from Van Doren et al. 2021 (CC BY 4.0). Full list in `docs/data-sources.md`.
