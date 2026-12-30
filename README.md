# TMR Lands

An independent 3D festival island with a photo-based interpretation of the Consciencia MainStage at Tomorrowland Thailand 2026. The island, four other stage designs and Island Radio are original. The lineup follows the December 2026 event, with optional YouTube sets and SoundCloud mixes. The design is an approximation based on the [Thailand press photographs](https://press.thailand.tomorrowland.com/media/album/32d39b78-2562-47e8-a7a6-cf5155c94144). Exact construction dimensions, unseen surfaces, show-control files and calibrated camera data were unavailable.

## Hear a DJ set

[Browse all artists](https://tomorrowland.saksorn.com/?artists=1) or [choose a Martin Garrix recording](https://tomorrowland.saksorn.com/?artist=martin-garrix). Each billing has at least two choices. The picker lists the event, uploader and length. A recording you choose becomes the default for that slot on this device.

[Martin Garrix at MainStage](https://tomorrowland.saksorn.com/?set=martin-garrix#mainstage/time-2350/pov) opens the [Thailand video](https://www.youtube.com/watch?v=QkGIWwEzhrY). [Play his January 2025 Friendship Mix](https://tomorrowland.saksorn.com/?set=martin-garrix&mix=1#roam/sunset/play-cj) opens a separate [Tomorrowland recording](https://soundcloud.com/tomorrowland/tomorrowland-friendship-mix-with-martin-garrix-january-2025) while you explore as CJ. Press **Play set** or **Play mix** to connect.

- Open **Lineup** or press **Y**. Select **Artists** to browse A–Z. Choose a name for the recording picker, a time for the stage view or the circular play button to start immediately. Search spans all three days. **All sets** includes filters for **Full sets**, **Audio mixes**, **DJ picks**, **Thailand videos** and **All videos**. Select **All stages** when starting from a single stage. Use the heart to build **My Plan**. **Autoplay** can advance through the current selection.
- Tap the artist name on a phone to reveal the queue and controls. **Recordings** lets you change shows. You can share the current address for a specific catalog choice. Personal YouTube URLs stay on this device. **Join** takes you to the artist’s island stage at the scheduled time. A mix keeps playing as you walk, change cameras or meet guests. Close the player to stop it. The original scores are under **Island Radio**.
- The light rig and dancers follow the player clock at an estimated tempo. Tap **B** on the beat several times or use **Tap beat** to adjust timing during a set. Music sync and Motion must be on for the full light show. An external window has no link to the game clock.
- Some videos can only be watched on YouTube. The player offers the original watch page, a retry and alternate music where available. With the link button, paste a single YouTube video URL for a slot. The game keeps only its ID in this browser. Each artist’s recording picker also links to a YouTube search.
- Players load on request through the [YouTube IFrame API](https://developers.google.com/youtube/iframe_api_reference) and [SoundCloud Widget API](https://developers.soundcloud.com/docs/api/html5-widget). Streaming needs an online browser and HTTP or HTTPS. Playback availability depends on the source and the browser. No streamed media is bundled in the game. The local HTML edition includes the timetable and Island Radio.

### Sources and coverage

The [festival lineup](https://thailand.tomorrowland.com/en/line-up/?day=2026-12-11&page=timetable) and [archived timetable](https://www.unorthodoxmusic.co.uk/tomorrowland-thailand-2026-set-times/) cover 11–13 December 2026. The game lists 158 named time slots in Thailand time. Midnight sets stay with their festival day. The unnamed Sunday 17:00 Papillon slot is omitted.

The seven programs use five island scenes. MainStage stays at MainStage, Freedom uses Tidal, Crystal Garden uses Afterglow, CODEX and Papillon use Bloom, and CORE and Moose Bar use The Grove. The lineup and player show the original venue.

There are 109 distinct YouTube recordings for 110 time slots. They include 31 Thailand performances, drawn in part from [Tomorrowland’s replay collection](https://www.tomorrowland.com/article/tomorrowland-thailand-2026-relive/). Other performances are labeled by event. The short Garrix alternative is identified separately. The 21 additional SoundCloud mixes are from [Tomorrowland](https://soundcloud.com/tomorrowland). Select the player link to check the publisher or open a show separately. The game is independent of the festival and artists.

## Run locally

The deployable directory is `dist`. The HTML, modules, fonts, art, geometry data and optional fallback images are served directly. No application build or runtime dependency installation is required. From the folder containing this README, run

```sh
python3 -m http.server 8586 --bind 127.0.0.1 --directory dist
```

Open [the island](http://127.0.0.1:8586/) or choose a starting point below. The modular version needs HTTP. For a self-contained version, run `node tools/portable.mjs TMR-Lands.html` with Node 22.16 or newer and open the resulting HTML file directly.

| View | Local link |
| --- | --- |
| Walk in from the festival gates | [Free Roam](http://127.0.0.1:8586/#roam/sunset) |
| Visit Tidal at sunset | [In the crowd](http://127.0.0.1:8586/#roam/sunset/eyes/tidal) or [view the whole stage](http://127.0.0.1:8586/#tidal/sunset) |
| Play as CJ with the stage behind you | [Meet the crew](http://127.0.0.1:8586/#roam/sunset/play-cj) |
| Meet CJ at the gate | [First-person conversation](http://127.0.0.1:8586/#roam/sunset/eyes/cj) |
| Find Dre and Toni | [Drummer](http://127.0.0.1:8586/#roam/sunset/eyes/dre) and [Photographer](http://127.0.0.1:8586/#roam/sunset/eyes/toni) |
| Meet Mali at the gate | [First-person conversation](http://127.0.0.1:8586/#roam/sunset/eyes/mali) |
| Walk the islands as Mali | [Third-person view](http://127.0.0.1:8586/#roam/sunset/play-mali) |
| Stand in the MainStage crowd | [Attendee POV](http://127.0.0.1:8586/#mainstage/sunset/pov) |
| Face the dancers | [Turn around at MainStage](http://127.0.0.1:8586/#mainstage/sunset/pov/people) |
| Run the MainStage lighting rig | [Light desk](http://127.0.0.1:8586/#mainstage/sunset/desk) |
| Steer from the helm under moonlight | [Coastal Run](http://127.0.0.1:8586/#roam/midnight/eyes/coastal-run) |
| Watch dawn from the fairground | [Sky Wheel at 06:15](http://127.0.0.1:8586/#roam/time-0615/eyes/sky-wheel) |
| See night fall as you explore | [Moving sky from 18:00](http://127.0.0.1:8586/#roam/cycle-1800) |
| See all five venues | [Daylight map](http://127.0.0.1:8586/#island/daylight) |
| Golden hour | [Front](http://127.0.0.1:8586/#mainstage/sunset) |
| Daylight at audience height | [Crowd](http://127.0.0.1:8586/#mainstage/daylight/crowd) |
| Gold fans and procession | [Wide](http://127.0.0.1:8586/#mainstage/sunset/wide) |
| Fireworks | [Midnight](http://127.0.0.1:8586/#mainstage/midnight) |
| Stage and island | [Aerial](http://127.0.0.1:8586/#mainstage/sunset/aerial) |

## Play

After 15 seconds of loading, you can keep waiting, choose **Reload** or open the **Gallery** to explore the five stages as still images. If your graphics driver stalls on startup, add `?gallery=1` to the address before the `#` to open the gallery directly. **Try 3D** returns to your original Free Roam view. If the browser switched to the gallery automatically, choose **Retry 3D**. If the 3D map works but the paths are missing, choose **Retry Free Roam**.

On the map, choose **Start story** with a tap, Tab then Enter, or **A** on a standard controller. Follow the gold diamond to the person named in the objective. **Continue story** resumes a saved checkpoint or suggests the next unlocked job, starting with one from each thread. You can pick a different job in **Phone → Jobs**. Leaving before a checkpoint can mean starting that job again.

For an open visit, choose **Free Roam**, press **R**, or use the controller’s Menu button. On your first visit, follow the gold route to meet Dre at the gate. Use the gold prompt once to hear his offer, or head off on your own.

Move the pointer, press **Tab**, or tap **More actions** (three dots) to show the controls. Open the phone with **K**, the phone button or **View** on a controller. Use the music note for DJ sets and **Phone → Radio** for Island Radio. On touch screens, tap **More actions → Map** to leave.

Open the festival passport with **M**. Pin a stop to follow the gold route on the minimap, or select **Travel** to go there immediately. At the destination, use the gold action prompt to earn a stamp. Completing all 16 stops unlocks the Headliner outfit.

- Join the audience at MainStage, The Grove, Tidal, Bloom and Afterglow. Select **Return** to resume exploring. At a stage, keys **1–5** select Front, Crowd, Wide, Aerial and Attendee POV. The fifth camera lets you walk at eye height and look around the people beside you.
- Ride the Sky Wheel, trigger the Sun Fountain or change clothes at Sunset Market and Lantern Row.
- Board the launch at Sunrise Pier, West Pier or East Pier. Steer to Beacon Key to light the lighthouse, or dock at Palm Retreat and rest in the beach hammock. The launch can board and dock at all five piers.
- Choose **Coastal Run** in the passport for a 1.17 km time trial. Start the clock with the throttle. Pass between the gold buoys, look for the next blue pair and try to beat your best time.
- In **Island album**, select a photo to travel to its location. Use the camera button, **P** or press the right stick during each activity. Capture hands in the air at MainStage, the fountain jets, the Sky Wheel ride, a launch doing at least 20 km/h, the lighthouse signal and a rest in the hammock. All six unlock **Save souvenir print** in the album. The print adapts to the orientation of your shots.
- Choose **Light desk** in the passport, select it in the MainStage camera menu or press **6** at MainStage. Operate the rig from the elevated mixing position. Play any cues live or select **Loop** to record a four-bar sequence with Island Radio. Each cue repeats on the same beat. A single beat can hold one color, a wave and fireworks together. Pause the radio to pause the sequence. Select **Loop** again to clear it. A loop needs Motion enabled. Press **5** to rejoin the audience.

### Free Roam as a sandbox

The island reacts to what you do. Press **K** or tap the phone to see jobs, games with your best results, vehicles, the shop and your stats. It also has shortcuts to the map, the album and the sound settings.

Try **Phone → Games → Grand Island Loop** to start in a buggy facing the next gate. Walk up to a carnival booth or pick its name in **Games** to start on the mark. At Hoops, Knock Em Down or Ring The Bell, press **F**, pull **RT** or tap the action button when the meter reaches gold. Duck Shoot lends you a blaster if you have no water. Look towards the stars for double points. At Dance-Off, follow the arrows with **W A S D** or the left stick. Choose **Leave game** at any booth to stop early.

- **Jobs and games.** Gold diamonds mark the 12 story jobs. Blue flags mark six optional contracts, two per thread. Choose **Phone → Jobs** to check requirements and replay pay. Violet stars mark games. Play island races, the water slalom, stunt ramps, carnival stalls and the dance-off, hunt collectibles and buy properties for passive income. The objective, its timer and your progress appear at the top, and a marker shows the way. After a failed job, the phone lets you try again.
- **Switch puzzles.** Match the lit lamps in **On** to **Goal**. Face a lettered post and stop to see the handle and the lamps it changes. The follow camera lifts over your shoulder when needed. Look around to take control again. Flip the same handle twice to undo a move. The route suggests a useful next switch.
- **The Long Echo.** Stand still inside each recording circle. The light on Kit’s recorder turns red during a take. The meters show where the water or the Sky Wheel is loudest, even with sound off. You can turn to listen without interrupting a take.
- **Fist fights.** Punch with **F** or the left mouse button. Hold **Q** to block, or press it while moving to dodge. Step into the West Gardens boxing ring for ranked rounds, or heal up at the First Aid tents. The left arc around the radar is your health and the right one your stamina.
- **Water.** Pick a water toy with **Z**, the mouse wheel or **1–7**. Hold **F** or the left button to spray or throw, and **X** or the right button to aim. Buy toys and upgrades at the Soaker Shack, grab special pours at the Fizz Bar and join a match at the Splash Zone. The panel on the right shows the tank and the pressure. Pump with **R**, and hold it at a blue drop on the map to refill.
- **Vehicles.** Cyan squares are vehicles. Get in or out with **E**. **Space** is the handbrake and **H** the horn. Jet skis wait at the water.
- **Security.** Trouble brings up to five stars. The stars blink while security is searching. Keep out of sight and away from the search area on the radar until they go out. Getting caught costs a fine.

The passport map shows the same markers. Use the layer buttons to choose which kinds appear on the map and the radar. On a small phone, swipe across the buttons below the map or turn the phone sideways to see them beside it. Select any place on the map to pin it. First-time tips explain each activity when you first meet it, and **Phone settings** can show them again.

### Crew room and side work

Finish the opening job in any two of Sound, Colours and Street. Look for the house on the radar or pin **Crew room** in the passport. The green tent is east of the festival gate, just north of the race starts. Walk up to its sign and press **E**, **X** on a controller, or the gold action button. **Phone → Crew room** lists the prices anywhere. Buy upgrades at the counter.

| Upgrade | Coins | Effect |
| --- | ---: | --- |
| Market pass | 260 | Island shop prices drop by 20%. The phone shows the discounted price. |
| Tool bench | 175 | Parked repairs take half as long. |
| Costume rack | 145 | Disguises last 30% longer. |
| Dispatch desk | 220 | Timed deliveries allow 25% more time. |
| Medic bag | 110 | First aid costs half as much. |

A cross on the radar marks an incident. Follow the objective to help or walk away. **Phone → Messages** keeps notes from the crew. **Phone → Ledger** tracks the story, contracts, different routes finished on replays, job medals, six kinds of incident, venues, upgrades and 15 milestones. Existing saves get credit for completed work and recorded choices.

### Settings and story progress

Movement, camera and phone hints and the gold action prompt follow your bindings. Using each control retires its hint. **New game** brings them back. If storage is blocked, full or cleared during play, a warning appears once. Keep that tab open and download your story before freeing space or reloading. Clearing site data between visits removes the saved game.

Use the gear or open **Phone → Settings → All settings and controls**. Changes stay in this browser.

- **Display** offers graphics presets, individual effects, a performance readout and full screen where supported.
- **Audio** adjusts master volume and the music, effects, ambience and voices separately. Turn on Island sounds for the world mix. External streaming players have their own controls.
- **Access** includes Simple and Full HUD modes and high contrast for Free Roam. It adjusts HUD and panel text from 100% to 200%, subtitles, motion, and hold or toggle for aim, block and sprint. Motion follows the browser’s reduced motion preference until you change it.
- **Controls** lets you select a key or pad button and press its replacement. Choose **Swap** to exchange occupied bindings. Escape or B cancels. The phone always has a shortcut, and menus keep their standard navigation. **Reset controls** restores the bindings below.
- **Story → Download story** saves a JSON file of your jobs, checkpoints, choices, coins, tools, vehicles and records. You can keep a copy even when browser storage is full. Your passport, album, friends, plans and settings stay on this device.
- **Story → Load story file** checks the file locally and shows the job count, coins and active job before you confirm. Let the 3D island finish loading first. Escape cancels. **New game** starts Free Roam over.
- **Story → Restore backup** brings back the story you had before the last load or reset. Restoring swaps the two stories. Keep separate downloads for older versions.
- **Guide** lists your current controls. When you leave the tab or disconnect an active controller, choose **Resume** to continue. If the ending credits need scrolling, Tab moves between the text and the exit button. Use the arrow keys or Page Up and Page Down to read. Press Enter, Escape, A or B or tap the button to leave the credits.

The dashed circle on the radar and map marks the search area. Arrows mark potential exits. The bar under the warning shows how closely security is watching. Stay out of sight beyond the circle until the stars go out. A disguise shows its remaining time. Check the phone or passport for venue control. **N** marks Nimbus, **?** means contested and **✓** means free.

Use **Tab** and **Shift+Tab** or the D-pad to move between controls. Press **Enter** or **A** to choose and **Escape** or **B** to go back. D-pad left and right adjust sliders and lists. **LB** and **RB** scroll panels. Up and down scroll messages, the ledger and the credits. Choose **Phone → Pause** for a break. With a keyboard you can also press **Pause** in Free Roam.

### Choosing graphics

Open **Settings → Display**. Start with **Auto** to let the game adjust to your device. **Lite** saves work on slower devices. **Balanced** keeps rich lighting with lighter crowds and shadows. Try **High** or **Ultra** for more detail.

If walking feels uneven, try **85% resolution** or turn off **Ray tracing** first. Automatic resolution lets the game lower the rendered size during busy scenes. The frame cap offers **30**, **60** or **120 fps**. **Off** leaves pacing to the game and browser. WebGPU adds reflection quality, motion blur and **After the rain**.

Changing a setting shows **Custom**. Choosing another preset updates its effects and keeps your resolution, frame cap, ray tracing and rain choices. **Restore defaults** for the selected preset also resets those four choices. The optional **Performance readout** shows frames per second, frame time, rendered → output size, active preset and renderer. **Idle** means reduced motion has stopped drawing new frames. **Paused** means the world is on hold. Press **H** to hide the HUD. Photos always omit it.

### Default controls

| Light desk | Keyboard | Standard gamepad |
| --- | --- | --- |
| Open from MainStage Attendee POV | 6 | Menu |
| Amber lights | 1 | A |
| Blue lights | 2 | X |
| Crowd wave | 3 | Y |
| Fireworks | 4 | RB |
| Start or clear a 16-beat loop | L | Menu |
| Save a photo | P | Press right stick |

| Action | Keyboard and mouse | Standard gamepad in Free Roam |
| --- | --- | --- |
| Walk or steer | W A S D | Left stick |
| Look around | Click to capture the mouse, drag or use the arrow keys | Right stick |
| Sprint | Hold Shift while moving | Hold left stick button |
| Jump | Space | A |
| Punch, spray or throw | F or left button while the mouse is captured | RT |
| Aim | X or right button | LT |
| Block, or dodge while moving | Q | LB |
| Change tool | Z for next, U for previous, mouse wheel while captured or 1–7 | D-pad left and right |
| Pump, or refill at a water point | R | D-pad down |
| Use, board, dock or leave a ride | E | X |
| Drive, or steer the launch | W A S D | RT, LT and left stick |
| Handbrake | Space while driving | A while driving |
| Horn | H while driving | Press left stick while driving |
| Phone | K | View |
| Switch between follow and first person | C | Y |
| Dance or raise hands in a crowd | G | RB |
| Talk to a guest on foot | E at a Talk prompt, T or click the guest | X at a Talk prompt or D-pad right |
| Festival friends | J | Friends in the phone |
| Choose a job answer | 1–4 | D-pad left, right, down or up |
| Choose a reply | Number keys or click | D-pad, then A |
| End a dance or step back | Escape | B |
| Open the passport | M | Menu, then D-pad and A |
| Enable island sounds | V | D-pad up |
| Take a clean PNG photo | P | Press right stick |
| Hide or restore controls | H on foot | Hide HUD in the phone |
| Reset the view | Home or 0 | LB while driving |
| Full screen outside Free Roam | F | |
| Go back, or leave Free Roam | Escape | B |

On touchscreens, use the left stick to move and drag elsewhere to look. Push the stick to the edge to run. If you enabled toggle mode, tap **Sprint** instead. On smaller screens, look for the running figure above the stick. Tap the radar to open the passport.

The gold button changes with the activity. The buttons under your right thumb punch or spray, aim, block, change tool, pump and jump. Hold the largest one and slide to steer the jet. In a vehicle they become the handbrake and the horn. Tap **More actions** (three dots) for dance, camera, photo and sound controls. Close it to get your action buttons back. In Attendee POV you can also slide two fingers to walk.

## CJ and the festival crew

[Play as CJ](https://tomorrowland.saksorn.com/#roam/sunset/play-cj) to start at the festival gate with Dre and Toni. CJ is the starting character in a new Free Roam game. Older passports keep their character, clothes, stamps, lap times and friends. Walk with **W A S D** or the touch stick, drag to look around, switch cameras with **C** and dance with **G**. Open the passport with **M** and choose **Find Dre** or **Find Toni**. Look for Dre’s gold-trimmed headphones and Toni’s film camera. They remember CJ and tell the story of their first gigs from their own perspective.

[Meet CJ](https://tomorrowland.saksorn.com/#roam/sunset/eyes/cj) to talk to him in first person. Press **T** or tap his name. Ask about the snare he recorded in his dad’s garage, or choose **More → Love your outfit** to hear about his watch. Share a story or a dance and choose **Be friends** to trade wristbands. Open the friends list with **J** to return to the gate or invite him to a show. See [CJ’s design notes](tools/people/CJ.md) for the character, clothing and portrait.

### A rhythm with Dre

[Find Dre](https://tomorrowland.saksorn.com/#roam/sunset/eyes/dre), press **T** and choose **Show me a beat**. You can also find it under **More**, or say “Clap along with me.” Watch his hands and hear the first claps on beats two and four. Your character joins in automatically.

Choose **Backbeat**, **Every beat** or **Double clap** with **1–3**. The double adds a quick pickup before the next bar. Press **4** to trade the lead. Use **G** or **Finish rhythm** to return to the conversation. Dre can remember the rhythm and your dance moves separately.

### A portrait from Toni

[Find Toni](https://tomorrowland.saksorn.com/#roam/sunset/eyes/toni), start a conversation and choose **Take my photo**. You can also find it under **More**, or ask her “Could you take my picture?” She brings the viewfinder up to her eye and frames your current character. At the gate she steps around you to get the stage in the background. At a show she stays in the crowd.

Choose **Smile** or **Dance**. **Save photo** or **P** saves the current pose as a PNG without interface elements. **Back** or **Esc** returns to the conversation. Toni reacts to your last pose. **Leave** ends the conversation. The camera works with your festival outfit and all five characters. It uses only the rendered scene and never accesses a device camera.

### Meet three friends at the festival gate

Open **Passport** and choose **Meet**. Press **T** or tap the talk button, then ask about a personal story. Choose **Be friends** after sharing a moment. Press **G** to dance together and **J** to find them again.

- [Meet Nara](https://tomorrowland.saksorn.com/#roam/sunset/eyes/nara). Ask the dance teacher why she always carries a rainbow fan. She starts with hands up.
- [Meet Pim](https://tomorrowland.saksorn.com/#roam/sunset/eyes/pim). Ask the silk florist about her first flower. Follow her gentle sway.
- [Meet Kit](https://tomorrowland.saksorn.com/#roam/sunset/eyes/kit). Listen for the echo with a cinema technician who knows exactly two dance moves.

### Choose a character

Open **Passport** with **M** in Free Roam to play as CJ, Mali or one of three more festivalgoers. Your choice is saved on this device.

| Character | Outfit |
| --- | --- |
| [Nara](https://tomorrowland.saksorn.com/#roam/sunset/play-nara) | Pearl halter, forehead crystals and a folding fan that catches the stage lights |
| [Pim](https://tomorrowland.saksorn.com/#roam/sunset/play-pim) | Gold sleeves, floral embroidery and a lilac hairpiece |
| [Kit](https://tomorrowland.saksorn.com/#roam/sunset/play-kit) | White buttoned shirt, dark trousers, watch and black frames |

Choose **Switch back** to restore the festival outfit you wore before choosing a character. Meeting the character you currently play also restores that outfit, so there is only one copy of them in the crowd.

## Meet or play as Mali

[Mali](https://tomorrowland.saksorn.com/#roam/sunset/eyes/mali) is a 29-year-old costume designer from Bangkok. Tap **Talk to Mali** at the gate or press **T**. Choose **More → Love your outfit** to ask about the beadwork and the blue crystal in her headpiece. Ask about the piano to hear her story about playing with her sister. Trade wristbands and invite her to dance at any of the five stages.

[Play as Mali](https://tomorrowland.saksorn.com/#roam/sunset/play-mali) starts with the camera facing her. You can change characters in the passport and keep your friendship with her.

See [Mali’s design notes](tools/people/Mali.md) for the costume, shaders and portrait.

## Meet the crowd

At any stage, choose **Attendee POV** with **5**. Press **Q**, choose **Turn around** from the camera menu or press **D-pad down** to face the dancers. Press again to look towards the stage from the same spot. A link ending in `/pov/people` starts at eye level facing the audience. **Home** returns to the original spot and sightline.

**[Start with a conversation at MainStage](https://tomorrowland.saksorn.com/#mainstage/sunset/pov/people).** Look for the label above a guest. Press **T**, tap the label or select the person directly. [Start at the gate](https://tomorrowland.saksorn.com/#roam/sunset/eyes) to meet Kian in Free Roam. Press **C** to switch between the follow camera and first person. You can meet people while walking on the three islands and from Attendee POV at all five stages.

- Choose a reply or type into the box. Try “What brought you here?”, “Where are you from?”, “What’s your favorite song?” or “Let’s dance”. A guest can tell you a story, ask about your visit, pose for a photo and pick a real track on Island Radio. Choose **More** to find a high five at arm’s length or a cheer further away.
- Choose **Dance together** or press **G** during a conversation. Follow the guest’s eight-beat phrases, take the lead and try **Sway**, **Bounce** and **Hands up**. Finish the dance with **G** or the on-screen control. Music and dialogue have separate controls. While talking, **V** toggles voices and **P** takes a photo.
- After sharing a story, a dance or another moment, choose **Be friends**. Open the friends list with **J** or the friends icon. **Meet again** takes you back to the guest, even if they were walking when you met. In Attendee POV at a different stage, **Invite here** brings a friend to your dance floor. They stay for that stage visit, or until you invite someone else.
- Friends can wave when they spot you and remember things like a move you led or whether it was your first festival. The browser saves guest IDs, a small in-game portrait when available, your meeting spot and these choices. Removing a friend clears that guest’s history. Saves stay in the current browser and site.
- Each playable character has a distinct synthetic voice for both sides of the conversation. The speaker name changes as they take turns. Typed and dictated questions go straight to the guest. Choose another response at any time to interrupt. Data Saver skips the extra player voice.
- Dialogue is authored in English. The game recognizes a set of topics and plays locally rendered synthetic voices. Captions and typed replies work without a microphone. Optional dictation uses [browser speech recognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition) where supported. The browser may send audio to its speech service after you choose **One reply** or **Keep talking**. The game does not store audio or transcripts. The local game and voices work offline. Streaming music requires a connection.
- **Keep talking** listens again after the guest finishes. Try “Tell me your story”, “Tell me more” and “Can we be friends?”. Say “Could you repeat that?” to hear a line again. Select **Stop mic**, say “Stop listening” or press **Esc** to stop. A dance, leaving the conversation, switching tabs or a long silence also stops the microphone.

Walk between groups to see the guests up close. They step aside as you approach, take turns talking, watch the show, sing, clap and film their stage. With Motion enabled, press **G** to raise your hands and start a wave. Turn on **Island sounds** with **V** to hear the nearby claps. With Motion and dialogue voices on, pairs of visitors talk to each other and friends may call out when they spot you. Their voices move around you as you turn. These brief conversations pause while you talk. The small extra sound bank is skipped on connections that request reduced data usage.

In **Free Roam**, walk up to a guest and face them. When **Talk to…** appears, press **E** or tap the prompt. You can talk in either camera view. The camera moves closer for the conversation and returns to your chosen view when you leave. Press **C** to switch views. Jobs and activities take priority while you’re busy.

Stop beside a group at the gate, fountain or market and press **G** to dance. With Motion enabled, nearby friends can join in after a few beats. Start walking or press **G** again to stop. Listen for the sound of other walkers' footsteps changing with the surface beneath their shoes.

Character detail loads independently. A slow or failed download leaves a lighter crowd in view and keeps the controls working. The full characters appear in place when the assets arrive. High and Ultra extend the distance at which the richer faces and gestures are visible. Farther guests use simpler geometry and motion to keep the full audience on screen.

## Cameras, lighting and audio

- Drag to orbit, scroll or pinch to zoom. Shift-drag or use two fingers to pan. Select a venue on the map or switch from the venue menu. The address keeps the selected stage, lighting preset and camera.
- In an orbit view, use the arrow keys to rotate, W A S D to pan and + and − to zoom. F requests full screen outside Free Roam. Space toggles the current player outside Free Roam.
- Open the lighting menu at a stage or in Free Roam. Select a preset or drag **Festival time** to a particular minute. Play advances four festival minutes per second for a six-minute day. Links containing `time-HHMM` hold a time and `cycle-HHMM` start a running clock.
- Turn on **Island sounds** with the speaker button in Free Roam or Attendee POV. The V key also works at the light desk. Listen for changes in footfall, crowd noise, boat speed and nearby music. Turn beside the garden falls to hear the echo move from ear to ear. Each passing Sky Wheel cabin makes a double click at the loading platform. In **The Long Echo**, stand still until the recorder fills. Its countdown works even with audio off, and the job uses no microphone. Try clapping near a tent, on a pier, in the plaza and by the stage. The island mixes short stereo reflections from nearby surfaces when the browser supports them. In Free Roam you also hear fights, water, vehicles, security and jobs. Island Radio takes over the music while playing. Its volume slider controls both.
- Start Island Radio to hear a different synthesized track for each venue. With Music sync and Motion enabled, the MainStage sunset show follows the arrangement and switches to blue during the drops. Midnight holds the blue show. The audio clock drives the cue sheet, including after seeking.
- Filter Lineup by day or venue and use the heart to save a set. My Plan marks overlapping picks. The planner, passport, outfit, best time and preferences use browser storage when available. Clearing site data removes them.
- Each photo saves a clean PNG. For a challenge shot, the album also keeps a smaller copy in browser storage when available. Retaking a shot replaces its album copy. Switching browsers or moving an offline file may start a new collection.
- Auto selects a graphics preset. Lite caches stationary color and depth, cuts the pixel budget and keeps a moving subset of the crowd. High and Ultra redraw the full scene. All modes select actor detail from the height in screen pixels and keep the same number of people in the scene. Motion can be disabled independently and defaults to the device's reduced-motion preference.
- Free Roam and walking in Attendee POV use WebGPU on hardware GPUs and fall back automatically to WebGL 2. Add `?renderer=webgpu` or `?renderer=webgl` to force a backend. Gallery stills load on demand if 3D is unavailable or the graphics context is lost. A fresh page load retries the renderer. Stage switching, camera presets, lighting presets, radio and planner remain available in gallery mode.

## Ray tracing

Open Settings to change **Ray tracing**. It starts enabled and the browser remembers the selection. For the sharpest image, select Ultra. Auto can step down a level if the device repeatedly misses its frame budget. Lite caches the stationary part of the view until the camera or lighting changes. High and Ultra use a floating-point HDR pass where supported.

On WebGPU, switch on **After the rain** in Settings to add puddles and ripples. Try [the gate at sunset](https://tomorrowland.saksorn.com/#roam/sunset) with ray tracing on, then switch to [daylight](https://tomorrowland.saksorn.com/#roam/day). Paths start dry and the browser remembers your choice.

The renderer uses WebGPU by default on hardware GPUs, with automatic WebGL 2 fallback (`?renderer=webgpu` or `?renderer=webgl` forces a backend). On WebGPU, `gpu/rays.js` and `gpu/post.js` add ray-traced reflections, wet ground puddles, GTAO and contact shadows, volumetric light shafts, temporal anti-aliasing and filmic post-processing. On WebGL 2, primary surfaces are rasterized and shaders trace selected reflection, refraction and shadow rays through the scene. Water can reflect a boat outside the camera frame. Move around the Tidal stage to see the deck and equipment through the glass. The lighting of the MainStage stonework follows the show cues.

- `tracing.js` traverses a world-space grid for the island and a finer one for the concert bowl. Grid cells approximate distant geometry and its lighting. The audience and most moving rides are outside the live triangle pass.
- `precision.js` traces triangles for the MainStage canopy, Tidal deck and equipment, seven sailboats, the launch and nearby race buoys. The renderer reuses the acceleration structure when an instance moves.
- `tools/bounce.cpp` computes two diffuse bounces on the original static meshes. The separate LED contribution changes color with the show. These precomputed contributions stay active when live ray tracing is switched off.
- `lens.js` uses the depth buffer to add contact shadows and scatters the brightest lights before exposure. Devices without the required render targets keep the direct rendering path.
- `sunlight.js` adds a filtered, texel-aligned shadow map around the camera in daylight. Architecture, individual leaves and the deflected hammock cast shadows into this map. Farther away the renderer uses baked visibility.
- `grounding.js` projects a depth map of the visitor’s current pose onto nearby surfaces, including the stair treads and risers. Contact shadows follow each shoe in both camera modes.
- `underfoot.js` places grass on the walking grid, bends the blades under the visitor and leaves fading shoe prints on the sand. `signs.js` adds enamel signs to the promenade, shops and piers in Free Roam.
- The viewer streams the active ray grid and indirect lighting independently. Slow downloads update the current view when ready. Missing ray data leaves the camera and other lighting controls available.

## Scene

- `consciencia.js`, `reliefs.js`, `arena.js`, `deck.js` and `production.js` build the masonry, seven sculptural volumes, canopy, trusses, festival floor, mixing desk, procession and stage hardware. The first three MainStage views and Attendee POV use a larger audience bowl. The aerial view returns to the compact island.
- `model.js`, `geography.js`, `island.js`, `vegetation.js`, `rides.js` and `venues.js` generate the rest of the world. One scene unit represents eight metres.
- `materials.js` and `lighting.js` combine GGX reflections, Fresnel response, textured normals, wet stone, grain and weathering. `lens.js`, `film.js`, `beams.js`, `effects.js`, `moon.js` and `daylight.js` handle exposure, light shafts, fireworks and sky lighting. The moving sky reuses baked daytime visibility.
- `ocean.js`, `swell.js` and `wake.js` share wave motion between the water, hulls and floating marks. The hull shader clips against the wave height. `yacht.js` builds seven sailing rigs from a shared mesh with individual sail colors. `helm.js` and `instruments.js` connect the driver's hands and gauges to the launch.
- `crowd.js`, `portraits.js` and `passages.js` distribute the audience and give walkers space to pass. `neighbors.js` selects close guests and keeps their identities consistent. `rows.js` and `row-mesh.js` send the middle rows to the GPU in batches with one bone palette texture.
- `ensemble.js`, `faces.js`, `textiles.js`, `groom.js` and the accessory modules dress the close characters. `fibres.js` generates a shared map for hair coverage and highlights. `castlight.js` projects a separate shadow map around the visitor for contact between guests.
- `attendee.js` controls the on-foot concert camera. `visitor.js` and `gait.js` follow the player's stride, including the landings and individual stair treads. `footwork.js` transfers weight between steps, turns and shuffles. It follows the slope behind MainStage under each shoe.
- `skeleton.js` and `choreography.js` combine a 19-joint rig, captured motion, facial poses and two-link inverse kinematics to place the feet and aim the hands. `palms.js` shades the hands seen at eye level.
- `encounter.js` handles picking, close camera framing and invitations. `social.js`, `conversation.js` and `cast.js` manage responses and memory. `speech.js` streams one guest bank at a time and samples the face track from the audio clock. `acting.js` and `duet.js` layer reactions and synchronized movement onto the player and their partner.
- `fountain.js` simulates arcing jets, droplets and impact rings at the Sun Fountain. `desk.js` builds the control surface. `show.js` records cue combinations and follows the playback clock across seeks and track changes.
- `journey.js`, `routes.js`, `terrain.js`, `navigation.js`, `directions.js` and `coastal.js` handle motion, collision, routes, rides and the race. `soundscape.js` and `stage-audio.js` position the sound sources around the listener. `effects-audio.js` synthesizes the Free Roam effects for the same mix.
- `journal.js` checks the activity at exposure time, stores the six photos locally and lays out the souvenir.
- `actions.js` turns keys, mouse, touch and controller input into named actions. `hud.js`, `phone.js`, `roam-ui.js` and `hud.css` draw the Free Roam display, the phone and the maps. `crew-room.js` runs the upgrade counter and builds the inbox and ledger from game progress.
- `app.js`, `view.js`, `preview.js`, `controls.js`, `data.js`, `radio.js` and `schedule.js` contain navigation, preset lenses, user input, audio and planning. The game assets load from the site itself. The optional streaming players connect to their providers on demand. The About link opens the official photographs on request.

The timetable and player are in `timetable.js`, `schedule.js`, `concert.js`, `stream.js` and `audio-stream.js`. Recording IDs, source labels and timing live in `videos.js`, `recordings.js`, `mixes.js` and `set-clock.js`. Run `node tools/concert.mjs` for the schedule, source and clock checks.

## Browser checks

See the [web release guide](docs/RELEASE.md) for the clean export, update rehearsal, job-by-job input runs, publication and rollback warnings. Check the [asset inventory](docs/ASSETS.md) before distribution. For a file list with byte sizes and SHA-256 digests run `node tools/dev/release.mjs manifest`. Production HTTPS uses the matching release path in `dist/index.html` and `vercel.json`. Use the plain HTTP server above for local play.

Run `node tools/test.mjs` for the Node suites. With Playwright Chromium available, run `node tools/dev/opening.mjs keys /tmp` for the three opening jobs from a fresh map. Use `portrait`, `landscape` or `pad` in place of `keys` for touch or a simulated standard controller. Each run uses real-time input, reads the minimap route and saves captures in the requested directory. Software rendering can take several minutes per run.

Use `node tools/dev/opening.mjs load` for cold Free Roam startup, or pass an exported `dist` directory after `load` for comparison. It counts requests and completed response body bytes at the first ready frame with an active world, then verifies that W moves the player.

Use `node tools/dev/opening.mjs ui /tmp` for large-text panel fixtures and `node tools/dev/opening.mjs audio` for offline Web Audio measurements. The audio check measures four probes through the mixer, the finale cues and a combined sample with a local voice and stage feed. It also compares dry and reflected peaks at four locations and measures the stereo tails under mute and dialogue. It isolates the two waterfall channels and the individual sounds of the wheel and fountain, and checks the ambience mute. It excludes system audio, external players and hardware output.

## Check or rebuild assets

Node 22.16 or newer can run the integrity checks directly. The released binaries and gallery are already generated.

```sh
node tools/check.mjs
```

For character work, see the [character build guide](tools/people/README.md). Run `node tools/people.mjs` for focused checks without a browser.

For conversations, see the [voice build guide](tools/voices/README.md). Run `node tools/social.mjs` to check the rig, camera targeting, dialogue, audio banks, friendship saves and walking reunions. Use `node --test tools/voices/turns.mjs` to check microphone opt-in, turn taking, interruptions and timeouts with a simulated recognizer and audio clock. New voice banks are picked up by the portable build automatically.

For developers making changes, regenerate the relevant assets in this order.

1. After replacing either sculpture texture, regenerate the relief grids with `node tools/reliefs.cjs /path/to/onnx/model_quantized.onnx`. This optional offline step uses sharp 0.34, onnxruntime-node 1.20 and [Depth Anything V2 Small](https://huggingface.co/onnx-community/depth-anything-v2-small). The site only needs the finished grids.
2. After changing static scene geometry, run `node tools/bake.mjs 208` with a C++17 compiler named g++ and OpenMP available. The first pass covers the island and stage. The second computes visibility for the extended audience space. A per-mesh signature prevents a stale light field being applied to changed geometry.
3. Run `node tools/bounce.mjs 512` and `node tools/volumes.mjs` to generate the indirect lighting and the two ray grids. The first script uses the same compiler as the visibility pass. Run `node tools/bounce.mjs --test` to check emitter color, indirect light and occlusion against controlled scenes.
4. Run `node tools/walk.mjs` to rasterize the walkable surfaces and obstacles at roughly 17 cm per cell. `node tools/play.mjs` checks the destinations, routes, race and vehicle poses.
5. With the preview running, use `node tools/gallery.cjs` with Playwright Chromium and sharp available. Override the base URL with `FESTIVAL_URL` if needed. To regenerate a subset, pass names such as `tall`, `mainstage-blue-0` or `wide/island`. The fallback images and four album covers are captured from the live scene. Pass `people` for the views facing the dancers or `cj play-cj mali play-mali` for both views of the two playable guests. Run `node tools/people/monitors.cjs` after changing the stage gallery to update the guests’ phone screens.
6. Run `node tools/check.mjs` again and check the foreground, aerial and portrait views in a browser. Serve only `dist`. Rebuild the portable HTML separately if you distribute it.

## Credits

The island uses original scene meshes, generated texture artwork and original Web Audio music. Its clothed characters use the [MakeHuman core assets](https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md) under CC0. Walking and dancing are adapted from the [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu/) using the [2020 position fit](https://github.com/google-deepmind/dm_control/blob/main/dm_control/locomotion/mocap/cmu_mocap_data.py). The [character credits](dist/vendor/Characters.LICENSE.txt) travel with the offline edition.

The 23 character voices use original combinations of [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) English voices and the [ONNX Community conversion](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX). See the [voice credits](dist/vendor/Voices.LICENSE.txt). Only the generated recordings and timing data ship with the game.

The full press photographs are external references. The local vendor directory includes Three.js r170 under the MIT license and Cinzel and DM Sans under the SIL Open Font License, with license texts beside the files.
