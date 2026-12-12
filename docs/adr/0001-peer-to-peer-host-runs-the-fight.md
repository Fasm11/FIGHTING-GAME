# Peer-to-peer play: the Host's browser runs the fight

The game is hosted on GitHub Pages, which serves static files only and cannot run a game server. So the Player who creates a Room is the Host: their browser runs the fight and is the single source of truth, and the other Player's browser connects to it directly with PeerJS (WebRTC), sending only inputs and drawing the state it receives. The Room Code is the Host's PeerJS id.

We chose this over keeping a Node/Socket.IO server on a separate free host (Render, Fly), because it leaves one place to deploy, nothing to keep awake, and no cost.

## Consequences

- Pairing depends on PeerJS's free public broker. If it is down, no one can join.
- Without a TURN relay, some strict networks (school Wi-Fi, some mobile carriers) block the direct connection.
- The Host has no input lag; the guest has one round trip. Accepted for a casual game.
- If the Host leaves or reloads, the Match ends.
