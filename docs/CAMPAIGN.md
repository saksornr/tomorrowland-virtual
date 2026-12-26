# Sprint 1 campaign

The job list in Free Roam uses the prerequisites in [missions.js](../dist/missions.js). Open the phone with **K**, select Jobs, then find the giver using the radar. Gate friends can stand in for the player’s own character.

| ID | Job | Requires | First clear | Unlock | Choice |
| --- | --- | --- | ---: | --- | --- |
| sound1 | One Two, One Two | — | 60 | crew_badge | — |
| sound2 | Wrong Drum | sound1 | 120 | — | drum → pursuit, badge or diversion |
| sound3 | Clean Shot | sound2 | 150 | — | vance → poster or security |
| sound4 | Night Run | sound3, street1 | 220 | radio_amp | — |
| style1 | Something Blue | — | 60 | crystal_charm | — |
| style2 | Petal Rush | style1 | 110 | — | — |
| style3 | Eight Counts | style2 | 150 | — | floor → dance or fight |
| style4 | Wet Paint | style3 | 200 | festival_colours | — |
| street1 | Soup’s On | — | 70 | noodle_card | — |
| street2 | The Long Echo | street1 | 140 | — | — |
| street3 | Ramp Season | street2 | 180 | spare_generator | — |
| finale | The Last Set | sound4, style4, street3 | 1,000 | island_hero | end → tape or fight |

Finishing a thread also grants `thread_sound`, `thread_style` or `thread_street`. The phone reports the amount available on this attempt. Wrong Drum pays once. Other replays pay 40% rounded to whole coins with a minimum of 15.

## Playing Wrong Drum

Speak to Dre after completing the cable repair. Select an approach using the numbered buttons, phone or by turning and using the on-screen interaction prompt.

- **Tail the thief** west of the fountain. Wait when the trolley stops and keep some distance. Retrieve the instrument at the end of the path, then escape security.
- **Use the crew badge** at the security tent. Talk to the steward and sign out the drum at the patch box.
- **Start a dance circle** at the fountain. Dance to the eight arrow prompts and pick up the unattended instrument.

Return the fragile drum to Dre at the gate and finish the conversation. On a clean slot the two missions take cash from 250 to 430 before spending, security fines or other rewards.

## Recovery contract

Only Wrong Drum currently has durable mid-job checkpoints. A save records `sandbox.jobs.checkpoint` at each named step boundary. A restart rebuilds the objective, cast, load and listeners from the step definition, including a fresh chase for the escape step. Progress inside that step starts over. An owned fleet vehicle parked at the checkpoint can be remounted by slot. Temporary vehicles and missing rides fall back to walking. Explicit abandonment or a completed job clears the checkpoint.

Successful first clears commit the selected choices to `sandbox.jobs.flags`. A replay can change local route and medal without changing campaign choices. The finale acknowledges where the player sent Vance’s photograph. Later sprints cover additional ending consequences.

Run `node tools/test.mjs jobs` for all three routes, checkpoint reconstruction, retries, malformed saves, vehicle recovery, arrest and payout checks. For a packaged test, quit the game from the operating system after every objective change and reopen the same save slot. Check the objective, actors and cash. At the final conversation, quit once before payment and again after it. The total should rise by exactly 120 coins across both restarts.
