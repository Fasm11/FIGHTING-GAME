# Two Player Fight

A 1v1 fighting game in the browser. One player creates a room and shares the 4-letter code; the other joins with it. Play on a phone (on-screen joystick + A/B, held sideways) or a keyboard (arrows + Z/X).

| Input | Action |
|---|---|
| A / Z | Punch |
| B / X | Kick |
| Hold left/right | Walk |
| Double-tap left/right | Dash |
| Hold down | Shield (blocks everything; a Special knocks you back) |
| Hold up + A/B | Special (stronger, about 3 s cooldown) |

Best of 3 rounds, 60 seconds each.

No server: the room creator's browser runs the fight and the friend connects to it peer-to-peer with [PeerJS](https://peerjs.com). See `docs/adr/0001-peer-to-peer-host-runs-the-fight.md`.

Run locally: `python -m http.server` and open http://localhost:8000. Tests: `node test/sim.test.js`.

Art: "Streets of Fight" by Luis Zuno (Ansimuz), CC0. `assets/` is built from the pack with `python tools/make_assets.py "<pack>/Assets"` (needs Pillow).
