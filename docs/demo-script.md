# Demo script: 2 minutes

Every step below was run in a browser at 390 px wide against `npm run dev`. The screenshots in `docs/screenshots/demo-step-*.png` were taken during that run.

## Before you start

- Run `npm run dev` and open `http://localhost:5173/#volunteer` on a phone or a 390 px wide window.
- Do the reset step (end of this file) so the device starts clean.
- The date does not matter. The "Heavy, with rough weather" sample level is scored as a fall night in any month, and the screen says so with the badge "Sample weather and season". The real risk rules still follow the research season dates (about 15 March to 5 June and 15 August to 30 November). Run in a 390 px browser with the clock set to 2 December 2026 and 1 July 2026, the whole script worked.
- Weather for tonight comes live from weather.gov. If it is slow or down, the app says "Weather unavailable" and still works. Step 2 replaces it with sample weather anyway.

## Steps

### 1. Volunteer sees tonight (0:00 to 0:20)

Open `#volunteer`. Show `hero-volunteer-390px.png` if the screen is not shared.

Say: "This is Layover. A volunteer opens it and sees tonight's risk as one word, low, elevated or high, with plain reasons. Below are the patrol routes and who is still needed."

Screenshot: `demo-step-1-tonight.png`.

### 2. Make tonight high (0:20 to 0:35)

Tap **Night details**. In the **Sample migration level** menu, choose **Heavy, with rough weather**.

Expect: the card changes to **HIGH risk**, with the badges "Sample data" and "Sample weather and season". Evanston lakefront reads `high`, the other routes `elevated`.

Say: "We have no live migration forecast here, so I am setting a sample level to show a bad night. It is labelled as sample data."

Screenshot: `demo-step-2-high-night.png`.

### 3. Claim a slot in one tap (0:35 to 1:00)

Scroll to **Routes**. Tap **Claim slot** on Evanston lakefront. The first time, a **Your name** field opens in the row. Type a name, for example `Sam`, and tap **Claim slot** again.

Expect: the row says **Claimed**, and **My boarding passes** appears at the top with the route, time, start point and the line "Look and report. Do not touch birds. Tell a trained member of your group."

Say: "One tap to claim. The first time it asks for a name, never again after that. The pass tells volunteers to look and report. Only trained members of the group handle birds."

Screenshots: `demo-step-3-name-step.png`, `demo-step-4-claimed.png`.

### 4. Coordinator sees the gaps (1:00 to 1:20)

Tap **Organization**. The night level stays the same.

Expect: **Coverage gaps** lists Evanston lakefront (1 more needed) and Lakefront south (2 more needed), and a line "Tonight is rated high. Extra patrol for Evanston lakefront, 5:34 to 7:35 AM." with **Post extra patrol**. The times depend on the date.

Say: "The coordinator sees which routes and windows still have no one. This is the same slot list, seen from the other side."

Screenshot: `demo-step-5-org-gaps.png`. Wide version: `hero-org-gaps-1280px.png`.

### 5. Post an extra patrol (1:20 to 1:35)

Tap **Post extra patrol**.

Expect: "Posted. Extra patrol for Evanston lakefront is open to volunteers." and a new **Extra patrol** slot, 0 of 2 filled, under Evanston lakefront.

Say: "On a high night the app suggests one more patrol. One tap posts it. The coordinator can still edit it."

Screenshot: `demo-step-6-posted.png`.

### 6. Volunteer sees it (1:35 to 1:50)

Tap **Volunteer**.

Expect: Evanston lakefront now lists **Extra patrol**, 5:34 to 7:35 AM, 0 of 2 filled. Under it you will see "You already have Evanston lakefront, 5:34 to 7:35 AM." because this volunteer holds a slot in the same window. A second device or a different name would see it open.

Say: "The new slot shows up for volunteers right away. Layover blocks double booking in the same window."

Screenshot: `demo-step-7-volunteer-extra.png`.

### 7. Gaps shrink (optional, 1:50 to 2:00)

Tap **Organization**, open **People**, tap **Load demo claims**. Do this after step 5. Loading demo claims first fills Evanston lakefront, and the extra patrol suggestion disappears because that route has no gap left.

Expect: "Loaded 4 demo claims." The regular Evanston lakefront slot shows 2 of 2 filled, Lakefront south shrinks to 1 more needed, and invented people appear marked "Sample data".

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

Expect: claims, posted slots, name and roster are gone, and the three sample routes return to their starting slots (screenshot `demo-step-9-reset.png`). The sample migration level is not saved, so after any reload set it again in step 2.

## Safety and labels to mention

- Layover coordinates existing groups. It does not train people or replace a group's protocols.
- Untrained people never handle birds. The passes say to look and report.
- Risk is only low, elevated or high, with reasons. It is not a prediction of bird deaths.
- Sample data carries a visible "Sample data" label.

## Known limits

- One device. Claims, slots, name and roster live in this browser's `localStorage`. Another phone sees none of it. Sharing across devices is future work.
- The routes, slots, demo people and migration level are sample data. The risk rules were checked against one Chicago dataset and one site, so treat the levels as a demo of the idea.
- Live weather can be unavailable. The app then says so and shows what it knows. Steps 2 to 7 do not depend on it.
- "Post extra patrol" only appears when tonight is rated high for a route with a gap. With the rough sample level that holds in any month. A real night outside migration season rarely reaches `high` for a route.
- Live building data from OpenStreetMap can fail or be rate limited. The app falls back to the saved extract and says so.
- Credits to show when asked: building data from Overture Maps Foundation (ODbL) and OpenStreetMap contributors, weather from weather.gov and Open-Meteo, collision and radar data from Van Doren et al. 2021 (CC BY 4.0). Full list in `docs/data-sources.md`.
