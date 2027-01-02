# Next (after p19 deploy, commit fddce0c)

LIVE: https://awlad-shabana-factory.github.io/gta-egypt/  (?v=43)
Deployed: p19 = steam sprites over the cart pots (animated), baladi bread stack in the basket,
two queue peds at the cart, cafe chairs lowered to 0.76m seat with a correct seated pose.

## Queued work
1. Sound: shop radio / voices inside the shop, more street ambience (WebAudio only, no assets).
2. A second job type (deliver فول orders from the cart) if the parent asks for more gameplay.
3. Steam is subtle in daylight; could add a warm rim light under the pot at night.
4. Traffic: a microbus that stops at the corner and takes a passenger.

## Deploy recipe
acquire config-h -> sudo? vault fill "GitHub awlad-shabana" password -> Confirm -> generate token (repo scope) ->
printf to /tmp/gh_token -> deploy1.py "<msg>" game.js -> delete PAT (Delete -> "I understand, delete this token") ->
cloud_browser report success -> release lease. Then poll live game.js for a unique string, screenshot LIVE with ?v=<n>.

## Test harness
- cdp.py: t.ws.settimeout(200); local server python3 -m http.server 8123 in /workspace/gta-egypt.
- Manual camera: window.__manual=1; g.camera.position/lookAt; g.renderer.render(g.scene,g.camera); then shot.
  (__manual stops the loop, so animation state freezes at the last tick value.)
- Hide the shop UI: style.transform='translate(-9999px,0)' (updateShopUI resets display every frame).
- Night: g.state.time=21; g.setTimeOfDay(21). Baseline framing: x=0,z=0,yaw=2.9,pitch=0.05,dist=11.
- Seated peds: sidewalk top is y=0.26; hip local y=0.808 (scale 0.94); seat 0.76 -> group y=-0.05 and legs
  rotation.x=-0.8 so the feet land on the sidewalk.
- Palm trunks block low camera shots near z~12.6; frame the cafe tables from the street side at y~1.5.

## p20 (deployed fa5539b, ?v=44) — cafe seated pose rebuilt
`seatCafe` IIFE replaced by `sitPerson(x,z,rotY,opt)`: group y=-0.10, hides standing legs
(`p.parts.lleg/rleg.visible=false`), builds thigh 0.17x0.17x0.56 @y0.78 z0.28 + shin 0.15x0.34x0.17
@y0.61 z0.56 + shoe 0.18x0.1x0.3 @y0.41 z0.62 per side at sx=±0.12, arms rotation.x=-1.10/-1.15.
seats: [[-8.7,..],[-6.9,..],[-5.1,..],[44.7,..],[46.5,..]] at z=12.52 facing π.
Verified live (fetched game.js for `sitPerson`, screenshots p20_live_cafe/cafe2).
NIT: a palm trunk at the cafe front eats part of the frame — consider moving that palm back.
Next queue: (1) shop radio/voices, (2) فول delivery job, (3) microbus stopping at the corner, (4) warm rim light under cart pots.

## p21 (DEPLOYED 223ce4a, ?v=45 — verified live)
Night light pass on the فول cart (foalCart):
- pot / lid / pot2 steel: metalness 0.9 -> 0.55-0.6, roughness 0.35 -> 0.42-0.45, colors lightened
  (pot 0x9aa0a6, lid 0xa9aeb4, pot2 0xb0b5bb). Before this the pot read as a black hole at night.
- new `potLights` + `potGlows` arrays (declared next to cartLights): warm PointLight 0xffab5e at
  (-0.35,1.12,0.18), distance 4.4, intensity nightF*6.0*flicker, plus an additive glow sprite 1.05 @ y1.10.
  Flicker = 0.86+0.14*sin(now*0.007)+0.07*sin(now*0.019).
- cart main light: y 2.05 -> 1.86, distance 11 -> 10, intensity nightF*9 -> nightF*6.5.
- cart glow sprite: scale 4.2 -> 3.0, y 1.95 -> 1.74 (it was blowing out the canopy underside).
Verified locally at t=21: /downloads/p21_pot_night_c.png (wide, cart front warm), p21_pot_night_d.png.
STILL HOT: canopy underside is bright orange at night; next tuning pass should cut the additive glow more.
To deploy: mint PAT (config-h, vault fill "GitHub awlad-shabana"), python3 deploy1.py "p21: warm night light under the cart pots + steel pots that read as steel" game.js, delete PAT, poll live for `potLights`, screenshot ?v=45.
Harness note: `?t=` in the URL does NOT survive (save restores time); set `__game.state.time=21; __game.setTimeOfDay(21)` in the eval instead.

p21 follow-up applied before deploy: cart glow 3.0 -> 2.3 @ y1.62, cart light y1.86 -> 1.62, intensity nightF*6.5 -> 4.6.
Live proof: /downloads/p21_live_cart_night.png and p21_live_cart_night2.png (t=21 at cart1 15.4,11.2).
Reported to parent. Remaining night nit: far lamp pools still read as flat bright patches on the pavement.

## p22 (DEPLOYED 5b4cfe8, ?v=46 — verified live)
Microbus kerb stop in `updateTraffic`: per-bus state machine run -> brake -> dwell -> go.
run: stopX = x + dir*rnd(60,170); brake when d<26; brake lerps z toward lane+dir*0.8 (kerb pull-in,
0.8 so it does not clip the parked cars at |z|~6.3) and target=min(target, d*0.9); at d<1.6 -> dwell
(rnd 3.2-4.6s) and `dropRiders(v)` fires at the START of the stop; go lerps z back to lane and re-arms
stopX = x + dir*rnd(150,330) once speed>5. Wrap-around resets stopX/stopPhase.
`dropRiders`: 1-2 makePerson peds at the kerb (y 0.06), pushed into `peds` with `zTarget` toward the
sidewalk; one says a line from RIDER_LINES via bubble(). Cap: peds.length<=66.
`updatePeds` new zTarget branch walks z, faces ±pi/2, and lerps y to 0.26 as it crosses the kerb.
Known: microbus model is a big boxy van, not a Toyota Hiace look — worth swapping the GLTF later.
Harness: `window.__step(dt)` drives the sim when __manual=1; stub renderer.render during bulk stepping
or it takes ~1s per step in SwiftShader. NEVER `pkill -f "http.server 8123"` in a bash call: the pattern
matches the bash command line itself and kills the call.

## Parent direction 2026-12-29 14:04 (applies to next increments)
- NO TTS voices for people in the shop: it will read as fake and break the game. Use code + free CC0
  RECORDED sounds (Freesound / Pixabay Sounds): shop hubbub, distant radio, chair scrape, paper bag,
  bell. No intelligible speech in the foreground. The only intelligible speech may come from a radio via
  a short free music/voice clip, kept low in the background.
- Microbus body: the boxy van is wrong. Find a free Toyota Hiace model (Poly Pizza / Sketchfab CC0), or
  remodel the body myself: slanted nose, split side windows, blue stripe, rear door steps.
- Explicitly: do not rush these; the game is fine and the parent is showing updates to the user as they land.

## Deploying binary assets
deploy1.py already accepts extra paths: `python3 deploy1.py "msg" game.js assets/audio/x.ogg` uploads each
as a blob in the same commit. Keep audio files small (mono, 22-44kHz, ogg/mp3, <300KB each) — the whole repo
is served by GitHub Pages.

## p23 (DEPLOYED ba802b0, ?v=47 — verified live)
Shop sound. assets/audio/shop_ambience.ogg = 16s CC0 slice of "Cafe ambiance.ogg" (Marble Toast,
Wikimedia Commons), mono 32kHz vorbis q2, 120KB, fades 0.8s at both ends.
Sound.loadShop() fetches + decodeAudioData into a looping source through a 3400Hz lowpass into its own
gain; Sound.shop(level) ramps that gain (0.35s) to level*0.40. tick() computes `inside` from SHOP bounds
(19..34 x 13..26, 1m skirt) and, outside, a 14m distance bleed at 0.45 max.
Door bell (Sound.bell) on entering; Sound.chair / Sound.paper foley every 6-15s inside; Sound.paper on
buying clothes/car. All procedural WebAudio (no TTS, per parent). Credit line added in index.html credits.
`Sound` is now exposed on window.__game for debugging.
UNVERIFIED BY EAR: nobody has listened yet — the buffer loads live (16s) and the gain reads 0.400 inside /
0.000 outside, but volume balance and loop seam need a human.
Harness note: __step() renders every call (~0.7s in SwiftShader) — for audio checks just sleep in real time
and read Sound.shopGain.gain.value instead of stepping.
Next: microbus model (Hiace or remodel), then فول delivery job.

## p24 (DEPLOYED 24c2d1a, ?v=48 — verified live)
makeMicrobus() now always returns makeMicrobusProc(); the van GLBs (van_41Rsh7ds1om etc.) are no longer
used for microbuses. New body: lower 1.98x0.5x4.9 @y0.66, main 2.02x0.74x4.9 @y1.24, taperBox roof
@1.72, short taperBox nose 1.98x0.42x0.5 @ (0,0.92,2.52), windscreen 1.86x0.68 @ (0,1.47,2.47)
rotation.x=-0.30 with a dark cowl under it, side glass strip 2.045x0.52x3.55 @ z-0.42 split by white
pillars at z 1.28/0.22/-0.86/-1.94, rear glass, blue band 2.06x0.17 @y0.98 + thin band2 @y0.74,
door seams/handles/mirrors, front bumper+grille+lights+plate, rear bumper+lights+two steps @z-2.56,
roof rack + rails. len 5.0, wid 2.05 (collision unchanged).
Screens: /downloads/p24_live_bus2.png (live), p24_bus_front.png / p24_bus_side.png (local detail).
Known: the nose is still fairly blunt from a low 3/4 front; could add a slight taper later.
Next: فول delivery job (take an order at the cart, deliver, get paid).

## p25 (DEPLOYED ca9bbcf, ?v=49 — verified live)
فول delivery job. FOAL_CARTS=[[15.4,11.2],[-52,-11.3]]; nearFoalCart() within 3.6m; startFoalJob() makes
state.job={kind:'foal',stage:0,addr,pay:rndi(260,420)} with an orange marker (0xff9a2e); completing it goes
through updateJob (needs state.driving + d<4.5) and pays out with a bubble + paper rustle.
interact() is bound to the E key and to tapping the #prompt element; the prompt shows «اطلب توصيلة فول»
when at a cart and no job is running, otherwise the vehicle prompt.
Verified: money 7320 -> 7696 in the harness, and live prompt/job screenshots p25_live_prompt / p25_live_job.
Known nits: the vendor bubble overlaps the zone banner in the middle of the screen; a flat sand patch is
visible east of the shop where the street should continue.
GOTCHA (cost me a live PAT for ~1 min): after clicking a token's Delete, you MUST re-run find for
"I understand, delete this token" and click the FRESH ref; a reused ref silently clicks something else and
the token stays alive. Always re-read /settings/tokens afterwards and confirm the row count is 0.
Next: vendor + customers inside the shop, then the two nits above.

## p26 (deployed fcf800a, ?v=50)
- `shopPeople` block in game.js before `/* ==== player ==== */`: vendor (white shirt, dark trousers) at (25.15,17.7) + two customers (blue at 20.9,16.05; ochre at 23.6,16.15). Feet at y=0.14.
- `SHOP_LINES` Egyptian Arabic lines; vendor bubble fires on the in-shop foley tick at (25.15,2.4,17.7).
- Foal-order bubble removed from startFoalJob (collided with the street-name banner) — p25 nit #2 done.
- Verified live: /downloads/p26_live_shop.png (wide, customers at counter), p26_live_shop2.png (vendor behind counter).
- NOTE: the shop overlay div id is `#shop` and the game re-shows it every frame while the player is in the shop zone, so it cannot be hidden with style.display for screenshots.
- makePerson has no distinct face (hair = top cap sphere), so rotY facing is not readable in shots.

### Still queued
1. p25 nit #3: flat sand patch east of the shop where the street should continue.
2. Phase 2 remainder: police stars (pursuit, police cars, stars rising/falling).
3. Nobody has listened to shop_ambience.ogg yet — needs an ear check.

## p27 (deployed 95e16eb, ?v=51)
- Vendor moved behind the counter: (23.15, 18.45) facing -z, bubble anchor now (23.15,2.4,18.45).
- Why the p26 live shot looked wrong: the screenshot camera sat at the shop door (z~13.6) right next to the window display plinth, so a product box filled the corner; and the blue customer was <0.5m from the lens. Verified both are fine from a normal view (/downloads/v26_a.png).
- Still need a clean live shot of the vendor behind the counter: the #shop menu overlay covers the middle of the screen inside the shop. Shoot from the left side, camera ~(20.0,1.9,15.4) look (23.15,1.25,18.45), and keep the player figure out of frame (player spawn far from the camera).
- Open question for the parent: replace the boxy shop figures with a GLTF character (Quaternius Adventurer, CC0, already in credits) before or after the police stars.

### p25 nit #3 (sand patch east of the shop) — findings so far
- Sidewalk is one continuous box: `sidewalk(0,11,1400,4)` → z 9..13 for the whole street, so the pavement itself is not missing.
- In `buildStreet()` a building is skipped entirely when its span overlaps the shop (`inShop = side>0 && (x < SHOP.x1+1 && x+w > SHOP.x0-1)`), so the gap is an empty LOT between the shop's east wall (x=34) and the next building on the +z side. Bare `sandMat` ground shows through at z 13..~30.
- Fix idea: after the street loop, place a filler structure east of the shop (small garage / second shopfront, x ≈ 34.4..45, z 13..24, h ≈ 11) so the building line is continuous, plus a low kerb wall.
- Top-down verification does NOT work: camera at y=70 renders an empty frame (fog/lighting). Use a low oblique camera from the road instead, e.g. (30,2.6,4) looking at (42,1.6,16).

## p28 + p29 (deployed d519c25 → ae41615, ?v=53)
- p28: infill building fills the empty lot east of the shop — `building(37.4, 19.5, 6.6, 13, 8.5)` + `roofClutter` + `shopFront(37.4, 13.05, 5.6)`, added at the end of `buildStreet()`. The lot was x 34..40.75 (next building starts at 40.75), z 13..26.
- p29: vendor at (25.05, 17.95) at the counter's east end. Putting him BEHIND the counter (23.15,18.45) hid him behind the glass case — only his head showed. Keep him at the counter end.
- Clean shop screenshots without the menu: park the player OUTSIDE the shop (?auto=1&x=26.5&z=10.5) and move the camera inside manually. Camera (26.6,1.85,15.2) → look (25.05,1.25,17.95) shows the vendor + counter clearly.
- Live shots: /downloads/p29_live_vendor.png, /downloads/p29_live_street.png.

### Next: police stars (the big Phase 2 remainder)

## p30 (deployed cd9adc0, ?v=54) — police polish
- The wanted-star system, police cars, foot cops and the busted/fine flow already existed from the Phase 2 build. Verified live: addStar(3) → 3 police cars + 2 foot cops, HUD ★★★☆☆, «الشرطة بتدور عليك».
- Added: `policeLiveryTexture()` + door decals «شرطة/المرور»; forced the police body white by clearing the map on the largest mesh in `policeCar()` (the GLB body is textured, so setting only `color` left it tan).
- Added `Sound.sirenStart()` / `Sound.siren(level)` — oscillator wail, no samples; level driven by nearest police distance in `updatePolice`.
- Minimap now draws police as flashing red/blue dots (in `drawMinimap`).
- `checkCrime`: the wanted timer only ticks while no police car is within 34m, so stars drop only after you actually lose them.
- Known cosmetic quirk (pre-existing, all cars): the front-left wheel sits slightly outside the body on the carA GLB.

### Next
1. Play the full chase end-to-end (hit a ped → chase → busted → fine) with no console help.
2. Shop ambience has still never been listened to by a human.

## p31 (deployed c14cb03 then 32d97cb, ?v=55) — chase verified by real play + two bugs fixed
- Played the loop with real key events + window.__step (renderer.render stubbed): F to get in, W to drive.
- BUG 1 (fixed, live-verified): the red `playerCar` at (21,6.0) was not `.mine`, so getting into the very first car by spawn counted as theft -> addStar(1) + police within 3s of starting. Fix: `playerCar.mine=true`.
- Live crime numbers: money 7320 -> 7280 (-40 per ped), stars 1, cops 1, zone «الشرطة بتدوّر عليك». Full run earlier: stars 3 -> 3 police cars + 2 foot cops -> busted -> -500 -> respawn at (13,7.6), stars 0.
- BUG 2 (patched, NOT yet re-verified live): a police car spawned inside a building and never moved (distance frozen at 104.6m while the player was stationary). Fixes in `spawnPolice` (10 tries for a free spot at |z|=6.2 lane, 36-54m from the player, old random-angle spawn kept as fallback) and in `updatePolice` (p2.stuckT: after 1.2s wedged, snap back onto a free lane 34m from the player, heading at them).
- Live shot: /downloads/p31_live_chase.png (in-car, HUD «الشرطة بتدوّر عليك ★», 7280). No police car in frame - it was the stuck one.
- Audio check (no ears, measurements only): assets/audio/shop_ambience.ogg = 16.0s, 119,897 bytes, 59.9 kb/s, mean_volume -13.7 dB, max 0.0 dB, 74 samples at 0 dB (a touch of clipping), no silent gaps >=0.8s at -45 dB. So it is real audio, not silence; still unheard by a human.

### Next
1. Re-run a full chase on the deployed build and confirm the police actually reach the player (the p31b fix).
2. Then: sound listen check, and the p30 cosmetic nits (wheel placement on the carA GLB).

## p32 (deployed 1cfe00d, ?v=56) — the arrest deadlock, fixed and verified live
- THE bug: `p2.bustCool` is `undefined` on a police car that never rammed. `undefined <= 0` is false and `undefined > 0` is false, so `if(d<3.2 && p2.bustCool<=0 && ...)` never fired. Police could sit at 0.2m from a stopped suspect for 15s+ and never arrest; only a cop that had rammed once (which sets bustCool=1.6, then decays to a number) could ever arrest.
- Also: a stopped suspect made the cop do laps - target speed was `d>3.6?33:5`, so it overshot, circled, and re-armed its ram cooldown.
- Fixes in updatePolice: `const pSlow=(!state.driving||Math.abs(state.driving.speed)<2.5)`; target speed `(pSlow&&d<11)?min(3.2,d*0.65):(...)` so the car pulls up and stops; ram only when `!pSlow`; ram cooldown for arrest 1.6 -> 0.35; `if(p2.bustCool===undefined) p2.bustCool=0;` and the arrest test is now `!(p2.bustCool>0)`.
- Live-verified on 1cfe00d: ped hit -> star -> police spawned 169m away in a lane -> closed at 26 u/s -> copd 6.0 -> «اتقبض عليك — غرامة ٥٠٠ ج.م», money 7280 -> 6780, stars 0, cops cleared, player back at spawn.
- Live shot: /downloads/p32_live_chase.png (white شرطة car stopped beside the player's car, red stars in the HUD). Camera that works for chase shots: `(mx+3.5, 7.6, mz+11)` looking at the midpoint `(mx,1.0,mz)`; a camera placed on the far side of the player from the cop renders black (it ends up inside a building at z<-13).
- Harness cost: with render stubbed, __step still costs ~0.3s/frame (drawMinimap every 2 frames); budget ~6 frames per eval call.

### Next
1. Sound listen check on assets/audio/shop_ambience.ogg (still unheard by a human; measured 16.0s, -13.7 dB mean, 74 samples at 0 dB).
2. Police car cosmetics: front-left wheel sits outside the body on the carA GLB.

## p33 (deployed 7efdcea, ?v=57) — floating shop banner gone, GLTF cars get real wheels
- Parent saw the p32 shot and read the red band as the shop sign floating over the street. It was the `banners()` IIFE: a 15x2.1 plane at (x, 6.6, 0) rotated y=pi/2 for x in [-18, 64], hung between poles at z=+-9.6 - i.e. strung across the road, one of them right in front of the shop. Removed the whole block (banners + poles). The shop's own facade mural (x=X0, y=6.2, «أولاد شبانة / حلويات شرقية أصيلة / phones») was always fine.
- Police wheel: not a stray wheel. The carA GLB ships Tire1..Tire4 at x=+-2.12, y=-0.35 / 0.61, all at z=-0.22 - two under the road, none on the sides, so every GLTF car floated with no visible wheels. `gltfVehicle` now hides any node named /^Tire/ and bolts on four `addWheel` wheels at (wid/2-0.02, +-0.36, +-len/2-0.66), pushed into `m.wheels` so they spin with the car. Affects every GLTF car, not just police.
- Live shots: /downloads/p33_live_street.png (street clean, shop sign on the facade), /downloads/p33_live_police2.png (police car with wheels on the ground).
- Parent said to drop the shop_ambience.ogg listen check: "سيبها - مش هنقفل اللعبة على حاجة زي دي".

### Next
1. A roadblock car at 4+ stars (spawn ahead in the opposite lane, hold position until the player is within ~18m, then chase) - designed, not built.
2. Then keep growing the chase: cops at 4-5 stars, maybe a fine/escape UI.

## p34 (deployed d38f86a, ?v=58) — police roadblock at 4+ stars
- spawnPolice: cap is now `Math.min(4,state.stars)` (was 3) so the roadblock has room. When `state.stars>=4` and no car has `.roadblock`, the next spawn is placed ~70m (tries 70/55/85) ahead of the player along their heading, in the opposite lane (`player.pos.z>0?-6.2:6.2`; uses the player's own z when heading is mostly along z), only if `hits()` is clear. Marked `v.roadblock=true`, heading turned to face the player.
- updatePolice: `const hold=(p2.roadblock&&d>18); const tgt=hold?0:(...)` - the car sits still until the player is within 18m, then chases normally.
- Live-verified with real play (ped hits to 4 stars): 4 cops, roadblock at 68m in the opposite lane, speed 0 while the player closed, first movement at d=17.9 (speed 2.2 -> 11.2).
- Live shot: /downloads/p34_live_roadblock.png (white شرطة car parked across the lane, more police behind). That shot used addStar(4) for framing; the trigger itself was verified in the real-crime runs.
- Camera lessons: at z<=-13 the camera is inside the building row (black/gray frames). Keep the camera at |z|<12 on the road side.

### Next
1. Chase still needs a sense of scale at 4-5 stars: only 4 cars total; consider 5 at 5 stars or a second roadblock.
2. Roadblock only blocks one lane (intended); no special crash-through behaviour if you ram it.

## p35 (deployed 030d102, ?v=59) — 5-star chase + the wanted level can finally fall to zero
- spawnPolice rewritten: `cap = stars>=5?5:min(4,stars)`; `wantBlocks = stars>=5?2:(stars>=4?1:0)`; a roadblock is placed whenever `police.filter(q=>q.roadblock).length < wantBlocks`. First block goes in the lane the player is heading into at 70m (tries 70/58/84), the second in the OTHER lane at 52m (tries 52/40/64).
- BUG found while testing escape: `checkCrime` decremented a star then left `crimeTimer<=0`, so the outer `if(state.crimeTimer>0)` never ran again - the wanted level dropped ONE star and stuck forever (a 1-star player stayed wanted for the whole session). Fix: after a star drops, `state.crimeTimer = state.stars>0 ? 14 : 0`.
- New `flashGreen(a)` (same pattern as flashRed) + «هربت منهم! الشرطة بطلت تدوّر عليك» when the last star goes.
- Live-verified on 030d102: addStar(5) -> 5 cops, 2 blocks at z=-6.2 and +6.2; decay 5->4->3->2->1 with crimeTimer resetting to 13.8 each step; 1 star -> 0 shows «هربت منهم! ...» (live run with the timer shortened, since a real escape needs 14s of sim per star).
- Live shot: /downloads/p35_live_5stars.png.

### Next
1. Nothing blocks the whole street: two roadblocks still leave gaps; consider a bus/truck across the road at 5 stars.
2. No reward/penalty moment for escaping beyond the message; parent was told.
3. Cops never cut the player off from a side street.

## p36 (deployed e60fa06, ?v=60) — 5-star blockade bus across the street
- `spawnBlockade()` / `clearBlockade()` next to clearPolice; `blockade={v,col}` module state. Called from updatePolice: `if(state.stars>=5) spawnBlockade(); else clearBlockade();` and clearPolice() calls clearBlockade().
- Placement: `makeBus()` at 46m (tries 46/58/34) ahead of the player, z=0, rotation `hd+PI/2+0.32` (angled across the lanes), `parked:true, maxSpeed:0`, `v.blockade=true`.
- IMPORTANT discovery: vehicles are NOT in `colliders`, so the world only blocks buildings - a parked bus was drive-through. The blockade pushes its own box `{x0:ax-3.4,x1:ax+3.4,z0:-6.9,z1:6.9}` and splices it out on clear.
- Excluded the blockade from `nearestVehicle` (no entering it) and from the crash-star loop in checkCrime.
- Live-verified on e60fa06: addStar(5) -> bus at (-14,0) rot 3.46; driving into it at 12+ the car bounced (speed -1.8) and stalled at x=-19.2, i.e. the collider holds. Below 5 stars the bus and its collider disappear (colliders 67 -> 66).
- Live shot: /downloads/p36_live_blockade.png (bus across the road, player's car stopped against it at 1 km/h).

### Next
1. Gaps at the kerbs: a careful driver can still get past on the pavement side. A second bus or wider box at 5 stars would close it.
2. The blockade bus is a plain white bus, not a police vehicle.
3. Bigger idea: parked vehicles generally being drive-through - only the blockade has a collider today.

## p37 (deployed 8c79aff, ?v=61) — the "white ball" was the touch joystick, barricade closes the street
- Parent flagged a big white sphere with a thin ring in the p36 shot as a stray wheel. It is `#stick`/`#knob` in index.html: the on-screen thumb-stick, which was showing on desktop too.
  - index.html: `#knob` restyled to a translucent glass knob with a light rim (was a solid white radial ball).
  - game.js joystick IIFE: `const touch=('ontouchstart' in window)||(navigator.maxTouchPoints>0); if(!touch) stick.style.display='none';` - a CSS `(hover:hover) and (pointer:fine)` media query does NOT work here (headless Chrome reports no fine pointer), so the JS check is the reliable one.
- Barricade: now TWO vehicles - `makeBus()` at (ax,-2.6) rot hd+PI/2+0.30 and `makeMicrobusProc()` at (ax+0.7,5.0) rot hd+PI/2-0.22 - plus one collider `{x0:ax-3.4,x1:ax+3.4,z0:-10.5,z1:10.5}` covering road AND kerbs. `blockade={vs:[a,b],col}`.
- Ram fix: the police ram used to displace the player's car with no collision test, shoving it through walls and through the barricade. Now `if(!hits(shx,shz,pv.wid*0.55))` guards the shove.
- Live-verified on 8c79aff: stick display:none; blockade vehicles at (-14,-2.6)/(-13.3,5); collider z -10.5..10.5; a car driving at the kerb (z=9.4) stops at x=-19 with a bounce instead of squeezing past.
- Live shot: /downloads/p37_live_blockade.png (no white ball).
- Deploy note: `deploy1.py "<msg>" game.js index.html` deploys both files.

### Next
1. Parked vehicles in general are still drive-through (only the barricade has a collider) - the parent has not asked yet but it shows.
2. Screenshot framing keeps failing: cameras placed behind the player end up on top of a parked vehicle. Use a high side camera over the road (y~8, z~+10) with the player's car moved out of the way first.

## p38 (deployed e537d36, ?v=62) — parked cars are solid
- `vehicleBox(v)` builds an AABB from the car's wid/len rotated by heading; `syncVehicleColliders()` runs at the top of the playing branch in tick() and gives every parked vehicle (and a `roadblock` car at speed<1) a collider, updating it in place. It drops the box when the car is `state.driving` or not parked, and `dropVehicleCollider(v)` is called from clearPolice/clearBlockade.
- Live-verified on e537d36: colliders 66 -> 82 at spawn; driving into the parked taxi at (34,6.6) the car stops at x=30.5 with a bounce (speed -0.3 -> 0). Full chase regression the same session: ped hit -> star -> police -> busted -> money 7280 -> 6780 -> back at spawn, stars 0.
- The camera also uses `hits()` to pull in, so parked boxes can pull the camera closer; the spawn view still looks normal (checked /downloads/p38_live_spawn.png).
- Known: moving traffic (the `traffic` array) still does not collide with the player - only registers a crash/star. AABB boxes over-block diagonally parked cars slightly.

### Next
1. Moving traffic collision (traffic array is separate from vehicles).
2. OBB or tighter boxes for angled cars if the over-blocking shows.

## p39 (deployed 5374b04, ?v=63) — moving traffic is solid for the player
- `trafficBlocked(x,z,r)` tests the player's car circle against each traffic car's axis-aligned box (len along x, wid along z - traffic always runs along x).
- updateDriving now: `const inTraffic=trafficBlocked(cur); if(!hits(nx,nz,r) && (inTraffic || !trafficBlocked(nx,nz,r))) move else bounce`. The `inTraffic` escape hatch stops a traffic car that drove into the player from locking them in place.
- Deliberately NOT applied to police (they use hits() only) so a chase never jams behind a microbus.
- Live-verified on 5374b04: driving at a stopped microbus at (40,4.5) the car bounces at x=36.6 (speed -1.4 -> 0.7). Chase regression the same build: addStar(1) -> cop 34 -> 5.7 -> arrested -> 7320 -> 6820 -> respawn, stars 0.
- Live shot: /downloads/p39_live_traffic.png (car stopped in the lane).
- Known: traffic does not collide with traffic or with police; they pass through each other on purpose.

### Next
1. Traffic braking for the player works only in-lane (`|dz|<1.7`); a car merging into your lane still drives through you.
2. Optional realism: traffic queues behind each other.

## p40 (deployed d52e1c5, ?v=64) — traffic brakes for what is really in its path
- `trafficBlocker(v)` (next to trafficBlocked, exposed on `__game`) returns the nearest obstacle ahead: `{ox,oz,hw,gap,kind}` where kind is 'player' (the player's current car), 'veh' (any other vehicle, incl. parked and other traffic) or 'ped' (player on foot).
- Lateral test is a real box overlap, not a lane-distance test: `overlap = v.wid/2 + hw - |oz - myZ|`, and the obstacle must overlap by >= 0.55 m (0.3 m for the pedestrian). That is what stops a kerb-parked car (z~6.3 vs lane 4.5, overlap ~0.45) from freezing the whole street.
- Braking: `target = min(target, max(0,(gap-1.2)*1.9))` plus a hard decel `speed = max(target, speed-13*dt)`; the old exponential-only model could not stop from 8 m/s before the obstacle.
- Honk: stuck > 1.5 s -> `bubble(..., pick(TRAFFIC_HONKS))` + `Sound.angryHorn()` (code-generated, no TTS), 7 s cooldown.
- Squeeze-past: only for kind==='player' and only when one of the two lane offsets (±2.3, clamped to 1.5..7.3 on its own side of the road) actually clears the obstacle by `need = v.wid/2+hw+0.4`. If neither side clears, the car waits behind instead of driving through. `passZ`/`passX` hold the offset until the obstacle is 3.5 m behind.
- Anti-deadlock: stuck > 14 s -> reset stuck and `pushThrough=4` (ignores blockers for 4 s), except when the blocker is the player's car, which can always move.
- Live-verified on d52e1c5: traffic car stops at x=21.3 with the player's car at 27 (1.25 m gap) and waits; pedestrian in the lane stops it 1.3 m away; 40 s flow test avg 5.6-11.7 with no permanent jam; chase regression addStar(1) -> police -> arrest -> 7320 -> 6820 -> respawn, stars 0.
- Live shot: /downloads/p40_live_traffic.png.

### Next
1. Traffic still does not collide with other traffic or police (on purpose).
2. A car merging into the player's lane from the kerb still passes through; only the player's own lane is protected.
3. Screenshot framing: `renderer.render` is re-called by the game loop, so a hand-placed camera can be overwritten before the shot lands - set the camera and shoot inside the same `__step`-free moment, or move the cars instead.

## p41 (deployed 98ccae3, ?v=65) — the crossing lights work
- `trafficLights[]` is filled by `trafficLight(x,z)`; `lightPhase` 0 green / 1 amber / 2 red cycles in `updateLights(dt)` (12 / 2.6 / 9 s) and `paintLights()` sets `emissiveIntensity` 1.7 on the lit lamp, 0.1 on the others. `updateLights(dt)` is called in tick() just before `updateTraffic(dt)`.
- Traffic stops for it inside updateTraffic, after the microbus block: `stopAt = CROSS_X - dir*11.5`, and if `lightPhase!==0` and the stop line is 0..22 m ahead, `target = min(target, max(0,(la-0.7)*1.4))`.
- The microbus now waits for the player: `kerbBusy(v,z)` is true when `|player.x - v.x| < 6.5` and the player is within `band = (driving? wid/2 : 0.65)+1.15` of the target z. It gates the kerb pull-in (brake + dwell), the merge back in 'go', and the generic return-to-lane line.
- Horn volume by distance: `Sound.angryHorn(vol)` scales the gain (default 1); the traffic honk plays only within 48 m and scales as `1-hd/60`.
- IMPORTANT fix found by the flow test: the p40 overlap threshold (0.55) made traffic stop for a *parked microbus* clipping the lane edge (overlap ~0.58), which jammed x≈-96 for 30-40 s. Thresholds are now per kind: ped 0.3, player's car 0.5, other vehicles 0.8.
- Live-verified on 98ccae3: red -> a car stopped exactly at the -60.7 stop line and pulled away on green; 40 s flow test avg 6.3-12.0, stopped 0-6 of 18; chase regression addStar(1) -> arrest -> 7320 -> 6820, stars 0.
- Live shot: /downloads/p41_live_redlight.png.

### SCREENSHOT BUG (cost three shots): `window.__r0=__game.renderer.render.bind(__game.renderer)` must be CALLED with the scene and camera - `__r0(__game.scene,__game.camera)`. Called bare it throws (`matrixWorldAutoUpdate` of undefined), the canvas keeps the stale frame, and the shot silently shows the page as it loaded.

### Next
1. Pedestrians ignore the lights and cross anywhere.
2. Traffic still does not collide with traffic or police.
3. The lights only exist at the one crossing.

## p42 (deployed 11311d9, ?v=66) — people cross at the crossing, on the light
- `crossers[]` is built right after the peds IIFE: 5 peds at x = CROSS_X±3.4 (jittered), z = ±10.2, pushed into `peds` with `dir:0, speed:2.1` so the generic ped loop does not walk them along the street but they still count for the crash/star logic.
- `updateCrossers(dt)` runs right after `updatePeds(dt)`: on red (`lightPhase===2`) and only in the first 2.5 s of red (`lightT<=2.5`), a crosser with no cooldown gets `zTarget = -side*10.0`, which the existing zTarget code in updatePeds walks (y follows the kerb, rotation handled there). On arrival `crossing` clears and `crossCool = rnd(10,22)` so they do not bounce straight back.
- Light timings changed to green 10 / amber 2.6 / red 13 so a crossing fits inside one red.
- Live-verified on 11311d9: at red all five are mid-road (z ±0.1) while cars sit on the stop lines (-84.2 and -59.8 vs lines -83.5/-60.5); on green nobody leaves the kerb.
- Live shot: /downloads/p42_live_crossing.png.

### Next
1. Away from the crossing pedestrians still walk into the road anywhere (there is no light there).
2. Cars do not brake for a pedestrian in the road on green.
3. Crossers and cars can overlap if a car is already inside the intersection when red starts.

## p43 (deployed 45d883f, ?v=67) — performance mode (Islam's Dell E5440: i5-4300U / 4GB / Intel HD 4400)
- `PERF` is detected right after the renderer is built: WebGL `WEBGL_debug_renderer_info` string, `navigator.hardwareConcurrency`, `navigator.deviceMemory`. Weak = swiftshader/llvmpipe/software OR /intel.*(hd|uhd|iris)|mali-[4-9]|mali-t[0-7]|adreno [1-5]xx|powervr|vivante|videocore/ OR cores<=2 OR mem<=2 OR (cores<=4 && mem<=4).
- Override order: `?perf=1` / `?perf=0` > `localStorage.gta_perf` > auto-detect. The start-screen button «وضع الأداء» writes localStorage and reloads.
- `applyPerfScene()` (called after the sun exists): pixelRatio min(DPR,0.75), shadowMap.enabled=false, sun.castShadow=false, fog 45/330, camera.far=900; and the inverse when off.
- `setupComposer()` is skipped when PERF.on - no bloom at all.
- `tex()` downscales every canvas texture to 0.5 before making the CanvasTexture.
- Density: traffic specs filtered to every other one (18 -> 9), peds 42 -> 20, street-light pool 14 -> 8.
- Stutter fixes that apply in BOTH modes: `updateStreetLights` used to allocate+sort a 26-entry array every frame (now only when the player moves 3m or the night factor changes by 0.03); `updateHUD` used to rewrite money/stars innerHTML every frame (now only when the value changes); the minimap draws every 5 frames in perf (2 otherwise).
- FPS: measured in `animate()` with `performance.now()` (NOT from the clamped tick dt) and shown in `#fps` when perf is on.
- Measured on headless SwiftShader at 560x340 (proxy, not his hardware): 741 ms/frame off -> 607 ms/frame on (1.22x). Same proxy: scene-only render 70 ms vs 957 ms/frame with the bloom composer, i.e. bloom was >90% of the frame there. Lights 18 -> 12, triangles 458k -> 383k.
- Live-verified on 45d883f: ?perf=1 gives traffic 9 / peds 25 / shadows off / dpr 0.75, no console error; the start screen shows «وضع الأداء: مفتوح ✓».

### Next
1. Need real FPS numbers from Islam's laptop (?perf=0 vs ?perf=1) to tune further: pixel ratio 0.6, fewer cars, or a "very low" tier.
2. Materials still compile with shadow defines when toggled at runtime; the toggle reloads so this is fine today.
3. Texture downscale only affects canvas textures, not the GLB models' own maps.

## p44 (deployed 042ca05, ?v=68) — traffic waits for people on the crossing
- `trafficBlocker` now also tests every entry in `crossers` (kind 'ped', half-size 0.45) within 40 m in x. The 'ped' kind never swerves, so a car simply waits, and the existing 14 s pushThrough only applies to 'veh', so a car will not drive through a standing person.
- Live-verified on 042ca05: a car braked to 1.3 m from a person standing in lane 4.5 and pulled away the moment she moved; chase regression addStar(1) -> arrest -> 7320 -> 6820, stars 0.
- Live shot: /downloads/p44_live_pedstop.png.

### Next
1. Real FPS numbers from Islam's laptop are still needed for the perf tuning (?perf=0 vs ?perf=1).
2. Draw calls are ~2700 per frame with 5974 meshes in the scene - the next real perf win is merging static geometry by material.

## p45 (deployed b7dc332, ?v=69) — perf mode cuts the draw calls in half
- The real cost was never the simulation (tick CPU is 0.6 ms with the render stubbed) but the draw calls: 4493 per frame from 5943 meshes.
- In perf mode `roofClutter()` returns immediately (roof tanks, dishes and roof ACs are never visible from street level) and `balconies()` does `continue` after the slab + rail, skipping the side panels, AC units and flower pots. That alone removes ~2500 meshes at build time (faster load too, which matters on 4GB).
- Live numbers on b7dc332 with ?perf=1: meshes 5943 -> 3451, draw calls 4493 -> 1801 (-60%), triangles 869k -> 362k (-58%). Software-renderer proxy frame time 738 -> 534 ms (1.38x, was 1.22x before this).
- Live shot: /downloads/p45_perf_street.png (street looks unchanged from eye level).

### Next
1. Still waiting on real FPS numbers from Islam (?perf=0 vs ?perf=1).
2. If still slow: merge static building geometry by material (the remaining ~1800 calls are mostly separate building/prop meshes), or drop pixel ratio to 0.6.

## p46 (deployed f037d02, ?v=70) — perf mode merges the static street
- `mergeGeometries` imported from libs/utils/BufferGeometryUtils.js. `mergeStatics(list)` groups direct children of `world` by `material.uuid + attribute-signature + indexed + cast/receiveShadow`, keeps groups of 3+, bakes each mesh's world matrix into a cloned geometry, merges and adds ONE mesh per group; originals are removed.
- It runs once, in perf mode only, right before the first `addVehicle(...)` call - everything added to `world` before that point is static street (walls, windows, balconies, signs, lamps, palms); cars, peds and police come later and are never touched. Wrapped in try/catch; a failure just leaves the scene unmerged.
- Live numbers on f037d02 with ?perf=1: draw calls 4330 -> 1318 (-70%), meshes 5722 -> 2247, triangles 869k -> 372k, 1201 meshes collapsed, no console error.
- Software-renderer proxy frame time is unchanged (536 ms) because that proxy is fill-bound, not draw-call bound; the win is CPU-side, which is what stutters on his dual-core i5.
- Live shot: /downloads/p46_merge_street.png (street intact).

### Next
1. Still need real FPS numbers from Islam (?perf=0 vs ?perf=1).
2. If the merge ever hides something, add `mesh.userData.noMerge=true` at creation.
3. Remaining perf levers: pixel ratio 0.6 tier, fewer cars, lower-resolution shadows for the non-perf mode.

## p47 (deployed 3e75924, ?v=71) — three graphics tiers
- `PERF.level` 0/1/2, `PERF.on = level>=1`. Auto: very weak (swiftshader/llvmpipe, cores<=2, mem<=2, or Intel HD 2-5xxx / Mali 4-5 / Adreno 1-4 / PowerVR) -> 2, weak -> 1, else 0. `?perf=0|1|2` and localStorage `gta_perf` override.
- Tier 1: no bloom, no shadows, dpr 0.75, fog 45/330, camera.far 900, textures 0.5, traffic 9, peds 20, 8 street lights, minimap every 5 frames.
- Tier 2: everything of tier 1 plus dpr 0.6, fog 30/220, camera.far 650, textures 0.4, traffic 6, peds 12, 6 street lights, minimap every 8 frames.
- The start-screen button cycles 0 -> 1 -> 2 -> 0, shows «الوضع: عادي / أداء / خفيف جدًا» and reloads.
- Measured on live: tier0 4557 calls / 871k tris / dpr 1.0; tier1 1310 / 373k / 0.75; tier2 1346 / 370k / 0.6. Software-proxy frame time 804 -> 536 -> 497 ms (tier2 is 1.62x tier0).
- Live-verified on 3e75924 with ?perf=1 and ?perf=2, no console error.

### Next
1. Still waiting on Islam's own FPS numbers for the three tiers.
2. If tier 2 is still slow: dpr 0.5, no minimap, 4 cars.

## p48 (deployed c9140c6, ?v=72) — the very-light tier drops the point lights
- Tier 2 creates ZERO street point lights (`for(let i=0;i<(PERF.level>=2?0:(PERF.on?8:14));i++)`). The glow sprites and light pools still read as lit lamps, so the night street still looks lit (checked /downloads/p48_night_lvl2.png), but every material in the scene stops evaluating them per fragment: scene lights 18 -> 4.
- Tier 2 pixel ratio 0.6 -> 0.5.
- Live on c9140c6 with ?perf=2&t=21: lights 4, dpr 0.5, 2187 meshes, 1306 calls, 368k tris, no error.
- Software-proxy frame time: 797 ms (tier 0) -> 465 ms (tier 2), 1.7x.
- JS heap is flat at 48-49 MB over 20 s of simulation, so the stutter is not a JS leak.

### Next
1. Islam's own FPS numbers for the three tiers are still the missing input.
2. If tier 2 is still under 30: drop the minimap redraw, traffic to 4, fog 180.

## p49 (deployed 984e549, ?v=73) — tier 2 is lit at night again
- Parent feedback: with zero street point lights the night street was too dark - ground, pavement and the player were invisible.
- Fix inside `setTimeOfDay`, only when `PERF.level>=2`: `hemi.intensity*=1.18`, `ambient.intensity+=nightF*0.35`, plus a new `nightFill` DirectionalLight (0xdfe6ff, castShadow=false, position 0.18/1/0.3) created only for tier 2, intensity `nightF*0.3`. `fill.intensity` is `nightF*(17 vs 9)` in tier 2. Lamp halos/pools slightly stronger (glow 0.85, pool 0.55).
- Scene lights in tier 2: 5 (hemi, sun, ambient, fill, nightFill).
- Found while tuning: a stronger warm fill makes the sand lot next to the shop blow out to a bright tan and the street reads like desert, so the fill is neutral and moderate. Tell the parent if they want it warmer.
- Live-verified on 984e549 with ?perf=2&t=21: asphalt, road markings, the player's car and the pavement are all readable, sky still black.
- Live shot: /downloads/p49_night_lvl2.png.

## p50 (deployed 5f45b00, ?v=74) — the minimap is never blank
- Parent saw a black minimap in the night screenshots. It is not a night bug: `drawMinimap()` writes to its own 2D canvas and was only called every 5 (tier 1) or 8 (tier 2) frames, so right after load - and in any screenshot taken in that window - the canvas is still empty.
- Now: `if(frameCount<4||frameCount%(PERF.level>=2?3:(PERF.on?4:2))===0) drawMinimap();` - painted on the first three frames, then every 3 frames in tier 2, 4 in tier 1, 2 in normal.
- Verified by reading the canvas pixels: avg RGB 60 / alpha 255 in tier 0, 1 and 2, day and night (was 0/0 in tier 1+2 at night before the fix).
- Live crop of the map at night in tier 2: /downloads/p50_map_crop.png.

## p51 (deployed 68bdc71, ?v=75) — perf mode also merges the shop interior
- `mergeStatics(world.children.slice())` plus `mergeStatics(shopGroup.children.slice())`. Live tier 2: 1105 meshes merged, 1204 draw calls (was 1306), 2040 meshes, 367k tris.
- TRIED AND REVERTED: a recursive `world.traverse` merge (1771 meshes) wrecked the render - black sky and a stray giant plane - because it mixed geometry that lives inside group transforms (palms/shop/lamps). Do NOT merge beyond direct children without testing the visual.
- Verified day and night screenshots after the shop merge: scene intact.
- Live shot: /downloads/p51_live.png.

### Next
1. Real FPS numbers from Islam are still the missing input.
2. Remaining draw calls are mostly vehicles (each ~8 meshes) and peds (~6 each); merging them needs per-vehicle batching, not a static merge.

## regression run (no deploy) — 2025-12-31 01:55 on ?v=75, tier 2
- enter car OK, driving OK, shop clothes purchase OK (7320 -> 7070), traffic light stops a car at the line (-84.5) while crossers cross, full chase star -> arrest -> 6570 -> stars 0, minimap painted (avg 61), no console error.
- The perf work has not broken any mechanic.

### Next
1. Still waiting on Islam's FPS numbers.

## p52 (deployed 960d19c, ?v=76) — honest loading state
- The world build + 23 MB of GLB parsing blocks the module for ~5.5 s (measured locally; longer on his laptop). During that the start screen showed a normal «ابدأ اللعب» button that did nothing - it reads as a hang.
- index.html: `<button id="play" disabled>بيتحمّل...</button>` + a `#play[disabled]` style. game.js: the early `loadbar` hide is gone; after `boot()` the loadbar hides, the button is enabled and its text becomes «ابدأ اللعب».
- Live-verified on 960d19c: disabled «بيتحمّل...» at first paint, enabled «ابدأ اللعب» once `window.__game` exists.

### Next
1. Still no FPS numbers from Islam.
2. Load is ~5.5 s locally; if it matters, defer the palm/market GLBs.

## p53 (deployed a0b7d21, ?v=77) — every vehicle collapsed to one mesh per material
- Each car was 15-30 separate meshes; `paintTint` cloned a material PER MESH, so a GLB car had 12 distinct material instances and could never be merged.
- Fix: `paintTint` caches one clone per source material; new `mergeVehicle(group,wheels)` bakes every non-wheel mesh into one mesh per (material, attribute set, shadow flags), protecting wheel subtrees and skipping invisible nodes (the hidden Tire nodes).
- Called from `addVehicle`, so parked cars, traffic and police all get it. No mechanics touched.
- Measured same build side by side (`index_before.html` = pre-p53 copy):
  - tier 2: calls 1162 -> 927 (-20%), triangles 365k -> 274k, vehicle meshes 624 -> 260
  - tier 0: calls 4539 -> 3937 (-13%)
  - live ?v=77 tier 2: 985 calls, 260 vehicle meshes, PERF.vMerged=328
- Regression (local, tier 2): enter car, drive, 4 wheels spinning (rot 25.04), shop purchase 7320->7070, traffic light stops car at -84.5 with crossers, chase -> arrest 6570 -> stars 0, minimap painted, no console error.
- Note: `index_before.html` + `game_before.js` are only for local A/B measuring; they are not deployed.

## p54 (deployed b2d62fd, ?v=78) — in-game performance report
- Islam has never sent FPS numbers, so he gets a one-tap report: `#diagSmall` («قياس», under the minimap), `#diagBtn` on the start screen, and the F8 / P key all open `#diag` with: tier + pixel ratio, average FPS over the last 5 s, worst frame in the last 10 s, count of frames > 50 ms, draw calls, triangles, GPU string, plus a sub line (screen, cars, peds, how the tier was chosen).
- `animate()` now keeps a 600-entry ring buffer of real frame deltas (`PERF.ft`), pushed before the clamped `dt`. Panel reads it live (game keeps running behind it).
- `photoMat` anisotropy is now 1 in tier 1/2 (was 4) - per-sample cost on Intel iGPUs.
- Boot profile measured with marks: module start 865 ms, GLBs done 1249 ms, photos+HDRI done 1785 ms, world build 2101->2391 ms, and `boot()` -> module end 2251 ms (first-frame shader compile / texture upload under SwiftShader). Total 5.4 s locally. The big real-machine cost is that last block, not the textures.
- Live-verified on b2d62fd: both buttons exist, panel fills, no console error.

## p55 (deployed b255e0e, ?v=79) — half-size street textures in perf tiers
- The 18 street textures (asphalt, paving, 4 wall sets x diff/nor/rough) ship at 1024x1024. `shrinkTex(tex,maxSize)` redraws them on a canvas at `TEX_MAX` = 1024 (tier 0) / 512 (tier 1) / 384 (tier 2), and `loadPhotoSet` shrinks d/n/r before handing them to `photoMat`.
- Measured with the same build A/B (`index_p54.html` = pre-p55 copy): texture pixels in the scene 31.05 MPx -> 6.72 MPx at tier 2 (-78%), i.e. roughly 165 MB -> 36 MB of texture memory with mipmaps. Boot time on the test box was unchanged (~4.5 s) because software rendering is not upload-bound there; the win is VRAM/RAM and upload on a 4 GB laptop.
- `PERF.bootMs` now records the load time and the report panel shows «وقت التحميل».
- Visual check at tier 2: day and night shots look the same as p54 (walls keep their detail).
- Regression: enter car, wheels spin, shop 7320->7070, traffic light, chase -> arrest 6570, minimap, no console errors. (One run missed the arrest because the sim timing differed; the rerun passed - it is the same flakiness as before, not a change.)
- Live on b255e0e: 70 textures / 6.72 MPx, drive works, no console error.

## p56 (deployed d2c297f, ?v=80) — share identical materials, deep-merge the static street
- Diagnosed first: tick (whole sim, no render) is 0.371 ms/frame, only 6 skinned meshes - the sim is NOT the problem, so peds/AI optimisation was dropped.
- The street was 1153 static meshes with 143 distinct material recipes: every window/rail/ledge got its own `MeshStandardMaterial` instance, so `mergeStatics` (keyed by material) could never join them.
- New `matSig(m)` (type, color, roughness, metalness, opacity, side, alphaTest, depthWrite, vertexColors, flatShading, envMapIntensity, emissive+intensity, every map uuid + repeat/offset, normalScale) + `dedupeMaterials(world, protect)` gives identical recipes one shared material, then `mergeStaticsDeep(world, protect)` bakes every static mesh into one mesh per (material, attribute set, shadow flags) using world matrices.
- Protected (never deduped/merged): `facadeMats`, `darkGlassMat`, `lampHeadMat`, `starMat`, lamp glow/pool and pot-glow materials, all transparent materials, `userData.noMerge`. Runs only when `PERF.on` (tier 1/2); `?m2off` disables it for A/B.
- Measured (`?m2off` vs default, same build):
  - tier 2: calls 963 -> 536 (-44%), meshes 1665 -> 880, 764 materials shared, triangles 276k -> 280k (+1.3%, the price of coarser culling)
  - tier 1: calls 1044 -> 595 (-43%)
  - live ?v=80 tier 2: 542 calls, 879 meshes, PERF.mergeSaved=1888, boot 5.7 s
- Visual A/B: shop interior is pixel-identical; street day and night look the same (night windows still glow because the facade materials are protected).
- Regression: enter, wheels spin, shop 7320->7070, traffic light, chase -> arrest 6570, minimap, no console errors.

## p57 (deployed 8f7c1db, ?v=81) — pedestrians: one material per torso, body baked
- Each `makePerson` torso was a BoxGeometry with an array of 6 identical materials -> 6 draw calls for one box. Now a single `mShirt` unless `opt.hoodie` (only the hoodie keeps a per-face array).
- New `mergeBody` inside `makePerson` bakes every child mesh that never moves relative to the body (head+neck, hips, hair, robe, scarf, veil) into one mesh per material. The swinging limb pivots, the turning torso and the contact-shadow blob stay separate.
- Measured: pedestrian draw calls 139 -> 106; total at a fixed street camera 590 -> 502 (-15%), meshes 891 -> 858. Live ?v=81 tier 2: 551 calls, 859 meshes, PERF.mergeSaved=2132. (Run-to-run variance is ~20 calls because traffic/ped spawn positions are random.)
- Visual check: pedestrians close up keep hair, head, arms, torso, pants, shoes and the abaya/scarf outfit; nothing missing.
- Regression: enter, wheels, shop 7320->7070, light, chase -> arrest 6570, minimap, no console errors.
- Local A/B copy: `index_p56.html` + `game_p56.js` (pre-p57).

## p58 (deployed e58db45, ?v=82) — palm textures shrunk inside the GLBs
- The two big palm models carried 2.3 MB and 1.6 MB PNG textures for leaves seen from a few metres. `shrink_glb.py` (workspace, uses PIL) rewrites a GLB: decodes each embedded image, resizes to 512 px, re-encodes JPEG (or PNG when the image really has alpha), rebuilds the BIN chunk with fresh bufferView offsets and fixes `buffers[0].byteLength`. Originals are kept in `assets/models/orig/` (NOT deployed).
- `palm_tree_ficLBIjGliK.glb` 2620 -> 318 KB, `palm_tree_2RUnO1Yi99P.glb` 1763 -> 181 KB, `palm_tree_A6cKJYFsIb.glb` 115 -> 110 KB, `market_LkNRqxdCKp.glb` 1171 -> 1155 KB. Total models 12.0 MB -> 8.3 MB.
- Verified: both palm models render identically before/after (`t_palm.html` side-by-side, same bounding box 10.7x14.17x10.06 and 15.28x17.24x16.55), alphaMode is OPAQUE so the JPEG conversion cannot eat a cutout. Live ?v=82 loads all 13 models, palms visible in the street, no console error.
- Local boot time unchanged (4.6-4.8 s old vs 4.7-4.8 s new) because the files are on disk there; the win is the download size for Islam's connection.
- To re-shrink other models later: `python3 shrink_glb.py assets/models/<file>.glb`.

## p59 (deployed d51e0a5, ?v=83) — the game tunes its own resolution
- `adaptQuality()` runs on the existing 500 ms FPS sampler. In tier 1/2, if FPS stays under 22 for 6 samples (3 s) it drops the pixel ratio in 0.1 steps (floor 0.35); if FPS stays above 50 for 10 samples (5 s) it creeps back up 0.05 at a time, never above the tier base (0.75 tier 1, 0.5 tier 2). Only render resolution changes - no density, no mechanic, nothing switched off.
- `ADAPT.locked` exists to freeze it; `state.playing` gates it, so it never fires on the start screen.
- The diag panel now appends «(اتخفضت تلقائي)» when the ratio is below the tier base.
- Also in this build: the material dedupe + deep merge moved off module load into `window.__staticMerge`, run two frames after boot while the start screen is up (skips vehicles/peds/crossers/police/footCops/player subtrees via a precomputed skip set). Saves ~150 ms of load on this box (`PERF.mergeMs` records it); `PERF.bootMs` is unchanged otherwise.
- Live ?v=83 verified: dpr 0.5 -> 0.4 on its own under the slow software renderer, 438 draw calls, driving works, diag shows the auto-lowered note, no console error.
- A/B copies: `index_p58.html` + `game_p58.js` (the live build before p59).

## p60 (deployed 1780e86, ?v=84) — food in the shop (a money sink that heals) + panel fit
- New `buyFood()`: 60 ج.م for +45 hp (cap 100). Refuses when hp is already full («صحتك تمام») or when money < 60, so it cannot drain the player. Uses the existing shop button pattern and the shop bubble.
- `#shop` gets a fifth button «أكل من المحل — ٦٠ ج.م (يظبط صحتك)».
- Fixed the panel overflowing off the top of a short screen (5 buttons pushed the title off-screen at 900x377): `max-height:calc(100% - 150px); overflow:auto` plus a compact rule in the short-landscape media query.
- Verified locally and live ?v=84: hp 35 + 60 ج.م -> hp 80 / money 740; full hp refuses; 10 ج.م refuses; regression (enter, drive, clothes 7320->7070, light, chase -> arrest 6570, minimap) all pass, no console error.

## p61 — car damage on foot + regen + low-health edge (commit 3907ee2, ?v=85)
- `index.html`: `#lowhp` div (z-index 55, radial red edge, pointer-events none).
- `game.js` `updatePlayer`: after the anim call, `state.hurtCool`-gated loop over `traffic.concat(vehicles)`; needs `Math.abs(v.speed)>=3.2` and squared distance <2.8 (`v.obj.position` vs `player.pos`). Damage `clamp(sp*0.95,6,22)`, cooldown 2.8s, `flashRed(0.5)`, knockback 1.5m, bubble line, `busted()` at hp 0.
- Regen: `state.hp += dt*1.1` when `hurtCool<=0 && hp<100`.
- `updateHUD`: `#lowhp` opacity = `hp<60 ? min(0.65,(60-hp)/90) : 0`.
- Local: hit → hp 89 from 100, cooldown 2.7, player pushed; regen 89→93 over 6s; opacity 0.49 at hp 16, 0 at hp 100. `t_regress.py` full pass. Live: code present in served game.js, opacity 0.4889 at hp 16, no console error. Traffic near the shop at t=9..13 runs ≤2.3 speed, so a live collision at speed was not reproducible from a teleport test; mechanic proven locally in the real sim.

## p62 — street events (commit 7057443, ?v=86)
- `game.js`: `EV_SPOTS` (10 pavement/road spots), `spawnStreetEvent(kind,x,z)` (kind: crash | fire | kid; optional x,z for tests), `resolveStreetEvent()`, `updateStreetEvents(dt)` (spawns after `state.evTimer` 40s then 45–85s between events; event expires after 80s).
- Rewards: crash 90, fire 110, kid 70 ج.م. `interact()` resolves an event within 4.6m on foot, before the foal-cart job.
- `index.html`: `#bHelp` round button (shown via `.on` class) wired to `interact()`; prompt reuses the existing `#prompt` bar, which now shows the event hint + «اضغط E».
- Minimap: pulsing yellow ring + orange dot for the active event.
- Local + live: spawn works, help button paid +110 (7320→7430), event cleared, no console error; regression full pass. Live screenshots p62_fire_close.png / p62_crash_close.png.
- Note: from a low, distant camera the flames hide behind the kiosk roof; from normal play distance they read fine.

## p63 — foot cops from 1 star + shouts (commit c987778, ?v=87)
- `updateFootCops`: spawn from 1 star (was 2), `want=Math.min(2,state.stars)`, run speed 3.6→3.9, and a per-cop `shoutCool` bubble (COP_RAM_LINES) when within 15m every 6–11s.
- Tried and REVERTED: lead pursuit in `updatePolice` (aim at player's future position). A/B in the same run was inconsistent (contact frame 84 vs 149, then 126 vs 81; ahead-frames swung both ways) because police spawn is random and a straight-line test cannot separate the two behaviours. Not shipped without evidence.
- Live: 1 star → foot cop spawns, runs in, shouts «نزّل نفسك يا بيه!» (screenshot p63_live.png). Regression full pass.

## p64 — talk to pedestrians (deployed 5675546, ?v=88)
- `TALK_LINES` (10 who/line pairs), `nearestPed()` radius 6.25 m², `showTalk()`, `talkToPed(o)`; `updateTalk(dt)` in updatePhase2; `interact()` order: street event → foal cart → vehicle → ped.
- Ped offers a delivery job ~34% of talks (`startJob()`), guarded `if(o.p && o.p.acts)` for crossing peds without a built character.
- HUD: `<div class="hud" id="talk">` + CSS `#talk` (bottom 150px, z-index 53); `#bHelp` now also shows for the ped prompt.
- Live test (860x430 live build): panel block, who/line correct, job offered once out of two talks, no console error. Shots: /downloads/p64_live2.png, p64_t1.png, p64_t2.png.
- Next deploy: commit after 5675546, ?v=89.

## p65 — car damage + mechanic (deployed 3186007, ?v=89)
- Every vehicle gets `hp:100`. Hard hits (`imp>8`, i.e. above ~29 km/h into a wall/traffic) take `(imp-8)*2.4` damage.
- Below 50 hp top speed drops (50 hp = full, 0 hp = 42% of maxSpeed) and a smoke sprite (`updateCarSmoke`) rises off the hood; the sprite is created lazily and is only updated for the driven car.
- `state.lastVeh` is set when you get out, so the mechanic knows which car is yours.
- `MECH` ped «الأسطى سيد — ميكانيكي» at (27, 10.4) on the sidewalk with a tire stack + toolbox; `role:'mech'` is special-cased at the top of `talkToPed` into `talkMech()`: 200 EGP repairs `lastVeh` (or a damaged car within 14 m), refuses politely with no money, says «زي الفل» when nothing is wrong.
- Placement matters: nearestVehicle radius is 4.5 m, so a ped standing within that of a parked car can never be talked to. Keep MECH at z≈10.4, x≈27.
- Live test: 7320→7120 + hp 100; refusal at 50 EGP; wrecked car limps (top 10.9 of 26). Regression passes (arrest step is flaky ~1 in 3 runs because police spawn positions are random - rerun before blaming the build).
- Shots: /downloads/p65_live2.png (mechanic + panel), p65_t2.png (wreck, smoke too subtle in the still).
- Next deploy: commit after 3186007, ?v=90.

## p66 — بنزينة (deployed f231a77, sign fix d71566c, ?v=90)
- Every vehicle has `fuel:100`; driving burns `|speed|*dt*0.05` (a full tank ≈ 110 s at full speed). Below 20 → warning zone, at 0 → 30% top speed ("limp") and «العربية خلص بنزين».
- Station `STATION={x:-100,z:9.6}`: pad, 4 posts, canopy roof + red stripe, 2 pumps, and a green «بنزينة / تعاون» sign on a pole at the kerb (z-3.8, board at y=3.3). Both sign faces are separate planes back-to-back; a plane's front faces +z, so the street-facing one needs `rotation.y=Math.PI`.
- `nearFuel()` = within 8.5 m of the station centre and |speed|<7. `refuel()` costs `max(30, ceil((100-fuel)*1.2))`, refuses with a message when short. Wired into `interact()` first (works while driving) and into the prompt block (`#prompt` + `#bHelp` label switches to «فوّل», reset to «ساعد» in the else branch and in the street-event branch).
- HUD: `#fuelwrap/#fuelbar` under the hp bar, `.on` only while driving; minimap shows a green station dot.
- Live test: 100→99.1 after 1 s at 18 m/s; refuel 35→100 for 78 EGP (7320→7242); 0 fuel tops out at 7.8 of 26; refusal at 40 EGP. Regression passes.
- Shots: /downloads/p66_live3.png, p66_t3.png.
- Next deploy: commit after d71566c, ?v=91.

## p67 — two new street events (deployed 5747afc, ?v=91)
- Event kinds are now `['crash','fire','kid','wedding','breakdown']`; geometry, `hint`, `pay`, `say` and the first bubble are all inside the `spawnStreetEvent` if-chain, so a new kind is one branch.
- `wedding` «زفة عريس»: white car with red ribbons + balloons + four guests, `Sound.horn()`, hint «زمّر لهم», pay 60, zone «زمّرت للعريس +60 ج.م».
- `breakdown` «عربية عطلانة في نص الشارع»: dark blue car with the hood tilted open, hazard cone, driver waving, pay 80.
- Verified locally all five kinds: prompt text, payout (60/80/90/110/70) and zone message each correct, no console error. Regression passes.
- Shots: /downloads/p67_live2.png (wedding), p67_brk.png.
- Next deploy: commit after 5747afc, ?v=92.

## p68 — street race (deployed e616db5, ?v=92)
- `RACER` «كابتن سامح» ped at (-30, 10.4) with a checkered start strip at z≈7.6; `role:'racer'` is special-cased at the top of `talkToPed` into `talkRacer()`.
- Talking on foot explains the deal; the race itself starts from `interact()` when driving: `nearRacer()` (9.5 m, |speed|<6) → `startRace()` takes the 100 EGP entry, sets `state.race={i:0,t:95}`.
- `RACE_CPS=[[-62,6.4],[8,-6.4],[78,6.4],[34,-6.4]]`; `raceMarker()` is a cyan torus + translucent beam at the current checkpoint, advanced in `updateRace()` (radius 5.5 m). Four checkpoints within 95 s → +500 EGP; timeout → race dropped, entry gone.
- Minimap draws the current checkpoint as a pulsing cyan ring; prompt while driving at the line reads «ابدأ السباق — اضغط E» with the button labelled «سباق».
- Live/local test: on-foot line correct; start 7320→7220; cps advance 1,2,3 then win 7220→7720; timeout clears the race. Regression passes.
- Shots: /downloads/p68_live.png (ring + zone), p68_t1.png (start line).
- Next deploy: commit after e616db5, ?v=93.

## p69 — rival car in the race (deployed 67c78ab, ?v=93)
- `startRace()` now also spawns a rival: `addVehicle(gltfVehicle('carB',...)||makeSedanProc(0x1f4fa8), -24, 6.4, -Math.PI/2, {maxSpeed:8})`, `rv.raceRival=true`, stored as `state.race.rival`. It starts behind the player's line at x=-24.
- Rival AI lives inside `updateRace`: steer with `atan2(dx,dz)` (the game's heading convention), turn capped at 1.7 rad/s, speed ramps to 8, 1.8 s pause at every checkpoint, advances at 6.5 m. Four checkpoints → `endRace(false,'rival')`.
- `endRace(win,why)` now takes a reason so the rival's message is not overwritten by the timeout text; `removeRival()` splices it out of `vehicles` and removes the mesh.
- Measured: the rival finishes in 34.1 s (1022 frames), so a clean player run wins. Player win still pays 500 and removes the rival (vehicles back to 22).
- Speed tip for tests: overriding `renderer.render` with a no-op makes `__step` loops ~10x faster in headless chrome.
- Shots: /downloads/p69_live.png (rival at the line), p68_live.png (checkpoint ring).
- Next deploy: commit after 67c78ab, ?v=94.

## p70 — horn + people jump out of the way (deployed 9c40924, ?v=94)
- `honk()`: works only while driving; plays `Sound.horn()`, puts a «بِيب بِيب!» bubble on the car, and 55% of peds within 14 m answer with `HORN_LINES`.
- `interact()` order is now: race → fuel → `honk()` (while driving) → street event → foal cart → vehicle → ped. Driving exit is still the «انزل» button (`bCar` → `toggleVehicle`), not E, so nothing broke.
- Mobile: while driving (and not at the race line or pump) `#bHelp` shows as «زمّر» with the prompt hidden; the label resets to «ساعد» in the else branch.
- Fast cars scare people: in `updatePeds`, `state.driving` within 12 m² and |speed|>7 → `SCARE_LINES` bubble, `o.scare=2.2`, `o.scareCool=7`, and `o.zTarget` pushed to the far sidewalk; the zTarget move uses at least 3.4 m/s while scared so they really get out of the way.
- Verified: button label «زمّر» while driving, horn adds bubbles, a ped at 7.4 moved to 9.3 heading for 11.7 within 20 frames. Regression passes (the lights check is jittery: one run showed -90.5, two reruns -84.5).
- Shots: /downloads/p70_live2.png, p70_t2.png.
- Next deploy: commit after 9c40924, ?v=95.

## p71 — shop delivery job (طلبية أولاد شبانة)
commit c1bb04d · live ?v=95 · verified in live build (job started, box on roof, HUD text, no console error)
- `SHOP_ADDRS` 6 Cairo/Giza addresses; `startShopJob()` sets `state.job={kind:'shop',addr,x,z,pay:260,t:95,late,dmg}`
- branded canvas-texture box (`boxMesh()`, 1.05×0.66×0.8, «أولاد شبانة / حلويات شرقية», red border) rides above the car (y 2.5 driving / 2.5 on foot)
- `updateJob(dt)` ticks the timer; late → pay halved («اتأخرت على الطلبية — الأجر نقص»); crash `imp>8` → pay ×0.6 («الطلبية اتخربت من الخبطة — الأجر نقص»)
- complete → «وصّلت طلبية المحل +N ج.م» + «تسلم إيدك، حلويات أولاد شبانة دي حكاية», box hidden
- shop panel button `data-act="shopjob"`; export `startShopJob`
- regression suite passed (lights −84.5, chase→arrest 6570→stars 0, map 60, no error)
- next deploy: bump `?v=96`

## p72 — معرض أولاد شبانة للعربيات (car showroom)
commit a4825f0 · live ?v=96 · verified live (3 cars built, buy button appears, purchase deducts and flips the board to «اتباعت», no console error)
- `LOT={x0:-82,x1:-64,z0:13,z1:25}` — asphalt lot (plain dark material + white line boxes + kerb, lifted to y=0.14 because the pavement plane hides anything at y≈0.03), sign «معرض أولاد شبانة للعربيات» on the left front corner (5.4×1.35, MeshBasicMaterial so it reads at night)
- `buildShowroom()` runs at the END of the module (before `window.__game`) — calling it next to the parked cars hits a TDZ error on the `const LOT/SHOWROOM` declarations
- 3 cars: توك توك 2,500 / سيدان 5,000 / ميكروباص 8,500, each with a canvas price board (1.9×1.15 at y1.45, z16.4) and a `v.showroom=true` flag
- `updateShowroom()` in `updatePhase2`: within 3.6 m shows `#bBuy` «اشتري العربية» + a zone hint; `buyShowroomCar()` deducts, sets `v.mine=true`, redraws the board «اتباعت»
- unsold showroom cars refuse to be entered (`toggleVehicle` guard) so they never count as theft
- shop menu `data-act="car"` no longer spawns a car out of thin air: it points at the lot; minimap draws the lot in gold with «معرض»
- next deploy: bump `?v=97`

## p73 — حوارات مصرية بردود (street dialogue)
commit 2ee1134 · live ?v=97 · verified live (7 trees, replies render, choosing a reply swaps the line, wanted-level branch works, no console error)
- `TALK_TREES` (7 people, each with 2 replies) + `showTalk(who,line,reps)` + `renderReplies()` + `chooseReply(i)`; reply buttons live in `#talkReplies` inside `#talk`, and `#talk.on` flips `pointer-events` on
- `talkTimer=600` while replies are showing, 5 s for plain lines (mechanic/racer keep the old 2-arg behaviour)
- reply actions: `job` → `startJob()`, `shopjob` → `startShopJob()`, `heal` → +15 HP, `scare` → ped runs
- `state.stars>=2` overrides the tree: «إنت اللي عامل المشكلة دي؟» with «مش أنا» / «أيوه ومفتخر»
- the old random 1-in-3 delivery job on talking is gone; the job now comes from a reply
- exports: `TALK_TREES`, `chooseReply`
- next deploy: bump `?v=98`

## p74 — جراج أولاد شبانة (garage)
commit 83bd582 · live ?v=98 · verified live (canopy + sign + bay built, free repair/refuel inside, «هات عربيتي» button, no-console-error, regression green)
- `GARAGE={x0:-90,x1:-84,z0:14,z1:22}` — declared NEXT TO `const LOT` (the minimap paints during module eval, so a late `const GARAGE` throws "Cannot access 'GARAGE' before initialization")
- `buildGarage()`: dark bay floor at y0.16, yellow stripes, red canopy on 4 posts, MeshBasic sign «جراج أولاد شبانة / تصليح وتموين على حسابنا», tool bench
- `updateGarage(dt)`: driving an owned (`mine`) car inside → `state.garageCar=v`, hp/fuel back to 100 with a 6 s cooldown and a zone message; on foot inside with a saved car → `#bGarage` «هات عربيتي» appears
- `fetchGarageCar()`: teleports the saved car to the bay, hp/fuel 100, heading π; no saved car → «مفيش عربية في الجراج»
- minimap: green garage block beside the gold showroom block
- TDZ lesson again: a top-level `try{ buildX(); }` must sit AFTER the consts it uses
- next deploy: bump `?v=99`

## p75 — أسلاك شوكة + مكبر صوت الشرطة (spike strips + loudspeaker)
commit faf76c5 · live ?v=99 · verified live (strip drops on the road, hit drops speed 16→6 and hp 100→86 with a wobble, shout line fires, no console error, regression green)
- `spikes[]` + `spikeMesh()` (dark base, 7 metal cones, yellow edges, y0.16 so it clears the pavement), `dropSpikes()` places one 34–68 m ahead on the road, `clearSpikes()`
- `updateSpikes(dt)` from `updatePolice`: drops one every ~21 s at 2+ stars while driving >7 m/s (max 2 on the road); a hit sets `v.speed*=0.42`, `v.hp-=14`, `v.spikeT=2.6` and the car pulls to one side until repaired (garage fixes it)
- `policeShout()` every ~13 s at 2+ stars: the nearest cop within 52 m says a random Egyptian line (قف مكانك / نزّل نفسك من العربية / إحنا عارفينك، وقّف حالاً / الشوارع مقفولة عليك) as a bubble + HUD zone
- `clearSpikes()` runs when stars hit 0
- next deploy: bump `?v=100`

## p76 — اعتراض بوليسي (police interception)
commit 4a018a9 · live ?v=100 · verified live (cruiser spawns 62 m ahead facing the player, closes 62→22 m in 2 s, no console error, regression green)
- `spawnIntercept()` in the police section: picks a free spot 50–96 m ahead across 5 lane offsets (parked cars block single-lane guesses), spawns a cruiser facing the player with `intercept=true`, zone «الشرطة بتقطع عليك الطريق من قدام!» + a «اقف مكانك!» bubble
- `updateIntercept(dt)` runs from `updatePolice`: only at 3+ stars while driving, every 15 s, and stops adding cars once `police.length>5`
- the normal chase loop already drives them at the player, so no new AI branch was needed
- next deploy: bump `?v=101`

## p77 — وضع الأداء بيتفعّل لوحده (auto performance watchdog)
commit afe4396 (p77b fix) · live ?v=101 · verified live at 1 fps: escalated to level 2, banner shown, game still renders, no console error; and a 58-fps run stays at level 0
- `AUTO` + `autoPerfTick(dt)` called first in `updatePhase2`: after a 4 s warmup it averages `PERF.fps` over ~6 s and, under 40 fps, raises `PERF.level` (0→1, or →2 when under 28), calls `applyPerfScene()`, resets `ADAPT`, repaints the perf button and shows «وضع الأداء اتفعّل تلقائي — كان فيه تهنيج (N فريم)»
- persisted in `localStorage: gta_perf` with `gta_perf_src='auto'`; the settings button writes `gta_perf_src='user'`, and a manual choice stops the watchdog for good
- **wall-clock, not game dt**: the first version accumulated `dt`, so on a 1-fps device it needed 16 real seconds per game-second and never fired. It now uses `performance.now()` plus a fast path (3 consecutive samples under 15 fps) so a broken device is caught within seconds
- only escalates up; it never lowers the level on its own
- next deploy: bump `?v=102`

## p78 — حوارات متفرعة من مستويين (deeper dialogue)
commit b26965e · live ?v=102 · verified live (level-1 reply opens a 3-option second round; «توصيلة بضاعة» starts the shop job; no console error, regression green)
- `chooseReply` now checks `r.reps`: when a reply carries its own `reps` array it calls `showTalk(who, r.say, r.reps)` instead of ending the conversation, so trees can nest to any depth
- عم صابر: «عندك شغل؟» → «توصيلة بضاعة» (`act:'shopjob'`) / «تاكسي» (new `act:'taxi'` → `startTaxi()`) / «سيبها المرة الجاية»
- مهندس طارق: «عايز أعرف حاجات في الشارع» → معرض / جراج / البوليس وأسلاك الشوكة
- ست نجاة: «البوليس بيسأل؟» → «عايز أهرب منهم» / «بسلامة»
- next deploy: bump `?v=103`

## p79 — الفلوس والعربيات بتتحفظ (localStorage save)
commit 613d249 · live ?v=103 · verified live (buy → save → wipe → load restores money, clothes and the bought car into the garage; no console error, regression green)
- `saveProgress()` writes `gta_save_v1` = {money, clothes, owned:[showroom names], clothesName}; `saveTick(dt)` autosaves every 6 s from `updatePhase2`
- `loadProgress()` restores money + clothes (recolors the character) and marks every owned showroom car sold/mine, redraws its board «اتباعت» and parks it in the garage bay as `state.garageCar`
- called once right after `buildShowroom()` at module end, and skipped when the URL has `auto` or `fresh` so the regression harness stays deterministic
- shows «رجعتلك بفلوسك وعربياتك يا باشا — N ج.م» on a real load
- gotcha: a patch block that only defines a function but is never inserted still passes `node --check`; the page then dies with «__game is not defined». Always confirm the code block landed with grep after patching
- next deploy: bump `?v=104`

## p80 — المعرض بقى ٦ عربيات (six-car showroom)
commit 840f0f1 · live ?v=104 · verified live (6 cars built at 4.4 m spacing, buying the bus at 16,000 deducts correctly, no console error, regression green)
- `LOT.x1` widened from −64 to −56 (the probe showed x −68..−56 free at z 14..26) so the row fits
- defs now: توك توك 2500 / سيدان 5000 / تاكسي 6500 / ميكروباص 8500 / ميكروباص كبير 11000 / أتوبيس 16000, cars at `LOT.x0+3.0+i*4.4`
- boards, garage, save/load all follow automatically (save keys on the car name, so old saves still work)
- next deploy: bump `?v=105`

## p81 — سهرة شارع بالليل (night street party)
live ?v=105 · verified live (night spawn picks sahra, dance resolve pays +150 and heals +8, no console error, regression green)
- new street-event kind `sahra`: canopy tent on 4 posts, 7 coloured bulbs (MeshBasic so they glow), stage, singer with a mic, speaker box and 4 dancers
- `spawnStreetEvent` now reads `const night=(typeof nightF==='number' && nightF>0.55)` and picks `night ? ['sahra','wedding','sahra','fire','breakdown'] : [old day list]`, so the party only shows up after dark
- hint «سهرة شارع — اقرب واضرب رقصة معاهم», bubble «سهرة! سهرة! تعالوا», pay 150, resolve shows «رقصت معاهم وخدت بقشيش +150 ج.م» and adds +8 HP
- 14 night spawns at 22:00 came out {sahra:6, wedding:3, breakdown:3, fire:2} — no crash/kid events at night
- next deploy: bump `?v=106`

## p82 — هليكوبتر الشرطة (police helicopter)
live ?v=106 · verified live (heli rises at 4 stars, crimeTimer holds while it is up, 40s on / 26s off cycle, leaves below 4 stars, regression green)
- new `heli` object + `buildHeli()` / `updateHeli(dt)`, called at the top of `updatePolice` so it also cleans up when stars hit 0
- body, glass cabin, tail boom, skids, a 2-blade rotor that spins, a blinking red light, and a translucent beam cone whose `scale.y` is the heli's height so the light always lands on the street
- hovers at 22 m (was 29, too high to see from the third-person camera) and circles the player slowly
- while it is up it holds `state.crimeTimer >= 9`, so the wanted level stops cooling down: «هليكوبتر فوقك! النور عليك والشرطة شايفاك»
- fuel cycle: 40 s on, then it flies off for 26 s («الهليكوبتر مشيت تشحن — اهرب دلوقتي»), so a 4-star chase is escapable and not a deadlock
- the deactivation message is skipped when stars are already 0, so it never overwrites the arrest text
- next deploy: bump `?v=107`

## p83 — كمين بوليس عند ٣ نجوم (3-star checkpoint)
live ?v=107 · verified live (checkpoint spawns at 3 stars in the player's lane, own collider only in that lane, clears at 2 stars, regression green)
- `spawnCheckpoint()` / `clearCheckpoint()` + `checkpoint` object; called from `updatePolice` next to the 5-star blockade, and cleared inside `clearPolice`
- built from three concrete barriers with orange caps, a red/white plank on two posts, three cones on the open side, a pulsing blue lamp, and a police car parked behind it facing you
- it sits in the lane the player is in and leaves the other lane open: «كمين قدامك! خد الحارة التانية»
- placement tries three clearance radii (3.0 / 1.6 / 0.9) across five distances ahead, then falls back to 62 m ahead; it is skipped entirely when |player.z| > 10 so a barricade never lands inside a building
- gotcha: `checkpoint` is a `let`, so putting it straight into `window.__game` captures `undefined` — it needs `getCheckpoint:function(){return checkpoint;}`
- next deploy: bump `?v=108`

## p84 — دهان العربية في الجراج (paint shop)
live ?v=108 · verified live (buy → paint 300 EGP → body turns red, refuses when broke, button shows only in the garage, regression green)
- `paintVehicle(v,hex)` finds the biggest mesh by bounding-box volume and recolours every mesh at least 55% of that volume, so wheels, lights and glass stay as they are; textured and transparent materials are skipped
- `PAINTS` = أبيض / أسود / أحمر / أزرق / أصفر تاكسي / أخضر / فضي, `PAINT_COST` 300 ج.م, each press moves to the next colour
- new `#bPaint` button («دهان ٣٠٠») in index.html, shown by `updateGarage` only while standing in the garage with a car in it
- the colour is saved as `paintHex` in `gta_save_v1` and re-applied in `loadProgress` (paintVehicle is a hoisted function declaration, so calling it that early is safe; do not reach for `PAINTS` there, it is a const defined much later)
- next deploy: bump `?v=109`

## p85 — عربية كشري في الشارع (street food cart)
live ?v=109 · verified live (spawns in the day pool, eating costs 30 EGP and heals 28, refuses when broke, regression green)
- new day street-event kind `food`: wooden cart on two wheels, a big pot with a lid and three steam puffs, a plate stack, a rice tray, a red/white striped awning on two posts, and a vendor standing behind it
- added twice to the day pool (`['crash','fire','kid','wedding','breakdown','food','food']`) so it shows up often; the night pool is unchanged
- `pay:0` and the hint says «عربية كشري — اقرب وكل طبق بـ٣٠ ج.م»; `resolveStreetEvent` handles `food` before the generic money add: money>=30 → −30 EGP and +28 HP, otherwise «معاكش ٣٠ ج.م للطبق» and the cart stays until the event times out
- gotcha: the bubble is a ternary chain ending in `'أنا تايه…')))));` — adding a branch needs one more closing paren
- next deploy: bump `?v=110`

## p86 — مشاجرة وحرامي في الشارع (two more day events)
live ?v=110 · verified live (both spawn from the day pool, resolve pays 80 / 100, regression green)
- `fight`: two men facing each other with raised fists and two onlookers standing back, hint «مشاجرة في الشارع — اقرب وفكّها», 80 ج.م
- `thief`: a man with a bag under his arm and the woman he robbed further down the street with her arm up, hint «حرامي! اقرب وامسكه», 100 ج.م
- the day pool is now `['crash','fire','kid','wedding','breakdown','food','food','fight','thief']`; the night pool is untouched
- the bubble text moved from a deeply nested ternary to an `EV_BUBBLE` lookup map — adding a kind no longer needs another closing paren (that chain bit me twice)
- next deploy: bump `?v=111`

## p87 — نيترو (nitro boost)
live ?v=111 · verified live (speed reaches 26×1.45=37.7 while holding accelerate+nitro, fuel drops, charge drains and recharges, flames visible, regression green)
- new `nitro={on,charge,max:3}`; while on and moving it adds 9.5 m/s² and lifts the speed cap by 1.45×, burns fuel at 1.1/s, and the charge refills at 0.20/s when off
- blue exhaust flames with a white core on a separate `nitroFlames` group placed behind the car each frame (it has to be its own scene group, not a child of the vehicle, because the vehicle group is rebuilt per model)
- `#bNitro` button in index.html, shown by `nitroTick` only while driving, dimmed when the charge is low; hold to boost
- nitro alone will not hold speed: with no throttle the 0.85/s drag eats the boost, so it is meant to be used while accelerating
- next deploy: bump `?v=112`

## p88 — تزويد العربية في الجراج (garage performance upgrades)
live ?v=112 · verified live (three buttons appear in the garage, buying deducts the price, top speed 26→31.2 at engine 2, turn rate +36% at tyre 2, nitro charge 3→5.4 at nitro 2, refuses when broke / when maxed, saved and restored, regression green)
- `upg={engine,tyre,nitro}` declared next to `nitro` (it is needed by `nitro.max` at module load), saved as `upg` in `gta_save_v1`
- engine: top-speed clamp ×(1+0.10·lv) · tyre: turn rate ×(1+0.18·lv) · nitro: `nitro.max`=3+1.2·lv, charge topped up on purchase
- two levels each, `TUNE` table: موتور 1200/1800 · كاوتش 900/1400 · شحنة نيترو 700/1100; `tuneLabel` shows the next price and «ماكس» at the top level
- buttons live in their own `#tunepad` row (bottom-left, just above the joystick) rather than inside `#pad`, because a seventh round button pushed the pad grid up over the money HUD
- `updateTuneUI(show)` is called from `updateGarage`, so the row only shows on foot inside the garage with a car parked
- gotcha: `loadProgress` runs at line ~5257, before `TUNE`/`PAINTS` are declared, so it may only touch `upg` and `nitro.max` — never the `TUNE` table
- next deploy: bump `?v=113`

## p89 — كلام الشارع (street chatter)
live ?v=113 · verified live (contexts resolve correctly for default/shop/night/stars/nitro/fast/tuktuk, chatter makes a bubble on the nearest ped, 9-16 s cooldown, horn triggers a shout about half the time, three new talk trees load, regression green)
- `CHATTER` map of Egyptian lines per context; `chatterContext()` picks stars → nitro → tuktuk → fast → night → shop → default
- `chatterTick(dt)` runs from the main loop after `updatePeds`, picks the nearest ped between 3 m and 34 m, and makes them say a line; cooldown 9-16 s so the street never turns into a wall of text
- `chatterHorn()` fires from `horn()` with a 55% chance, so a honk sometimes gets you a shout back
- shop context uses the existing `SHOP={x0:19,x1:34,z0:13,z1:26}` bounds, so people near «أولاد شبانة» talk about بسبوسة and حلويات
- three new talk trees: أم خميس (خضار), عسكري مرور, وليد من الجراج (nested replies point at the paint shop and the new tune upgrades)
- gotcha: bubble sprites land at the vertical centre of the screen in the default camera, right behind the zone banner — when photographing chatter, aim the camera so the ped sits in the left third
- next deploy: bump `?v=114`

## p90 — مطر بالليل (rain weather)
live ?v=114 · verified live (rain starts on its own and by `setRain(true)`, 650/1100 streak lines fall and recycle around the player, fog pulls in and greys out, level ramps 0.7/s and drains back, thunder rumble fires, regression green)
- `rain` object + `buildRain(n)` (LineSegments, 2 vertices per drop, 0.9 m streaks) built lazily on first use, 650 drops when `PERF.on` and 1100 otherwise
- drops live in a 64×26×64 box that follows the player, so the rain never runs out and costs one buffer upload per frame
- `updateRain(dt)` runs right after `setTimeOfDay` in the main loop: it also handles the weather cycle (55% chance to start at night, 28% by day, 50-110 s of rain then 110-240 s dry) and shows «الدنيا بتمطر — خد بالك في السواقة»
- `applyRainAtmosphere(k)` remembers the base fog near/far, pulls them to 30/320 and lerps the fog colour toward grey; it restores the base when the rain stops (setTimeOfDay rewrites the fog colour every frame, so the rain tint has to be applied after it)
- lightning: a random 0.16 s `ambient.intensity` bump every 7-18 s plus a new `Sound.thunder()` (filtered noise burst, no samples)
- `setRain(true/false)` is exported for tests and photos
- gotcha: `window.__step(1)` in a long loop (400 steps) hangs the CDP websocket; keep test loops to ~40 steps of dt 3 at most
- next deploy: bump `?v=115`

## p91 — شمسيات المطر وشوارع مبلولة (umbrellas + wet road)
live ?v=115 · verified live (all 19 peds get an umbrella while it rains and lose it when it stops, asphalt roughness 0.82→0.22 and metalness up while wet and restored when dry, traffic cruise ×0.78 in the rain, regression green)
- `buildUmbrella(col)` = open cone canopy (0.56 r, DoubleSide) + stick, one cached material per colour, parented to the ped group at y 1.92 with a slight tilt; colours from `UMB_COLORS`
- `updateUmbrellas(k)` attaches the umbrella lazily the first time the rain level passes 0.3, then just toggles `visible`, so nothing is built on a dry day
- `applyWetRoad(k)` remembers the asphalt material's base roughness/metalness/colour and lerps toward 0.22 / 0.55 / 18% darker, restoring the base when the rain stops
- both are called from `updateRain` on both branches (raining and drying) so the change fades instead of snapping
- traffic slows in the rain: `target*=0.78` right after `let target=v.cruise;` in `updateTraffic`
- gotcha: `state.camYaw=PI` puts the camera in FRONT of the player looking back at them, so a subject behind the player is never in frame; for a shot of someone across the street use `camYaw=0` with the player facing them (`heading=PI`)
- next deploy: bump `?v=116`
