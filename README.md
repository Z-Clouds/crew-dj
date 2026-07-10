# ⚓ CrewDJ — the 2018 music bot, resurrected

Vote songs up and down. Vote to skip. Build the playlist together. Self-hosted, so nobody can take it away from you this time.

## What actually happened to the old bots

Groovy and Rythm weren't killed by Discord — **Google/YouTube killed them**. Both ran as massive commercial services streaming YouTube audio (Rythm alone was in 20M+ servers), which violated YouTube's Terms of Service. Google sent cease-and-desist letters; Groovy shut down Aug 30, 2021, Rythm followed Sept 15, 2021. Public mega-bots were legally un-defendable at that scale.

The tech never died — it just went **self-hosted**. A private bot in your own server, run by you, for your friends, is exactly what the open-source community has been doing since. That's what this is. (Heads up: streaming YouTube audio is still technically against their ToS even at small scale — that's the gray zone every music bot lives in. SoundCloud/Bandcamp sources are cleaner; both are enabled here.)

## The democracy features (the whole point)

| Command | What it does |
|---|---|
| `/play <query or URL>` | Add a song or whole playlist to the shared queue |
| `/vote up\|down <position>` | Vote a queued song up/down — **queue re-sorts live by score** |
| `/skip` | Vote-skip: passes at 50% of humans in voice. Requester skips instantly |
| `/queue` | See the queue with live vote scores |
| `/nowplaying` `/pause` `/resume` `/stop` | The basics |

Votes toggle (vote twice = un-vote), up-votes cancel your down-vote, ties keep first-come order. All rules live in one file: `src/votes.js`.

## Setup (~10 minutes)

**1. Create the Discord application**
1. https://discord.com/developers/applications → **New Application** → name it
2. Copy **Application ID** (General Information)
3. **Bot** tab → **Reset Token** → copy the token
4. Invite it: **OAuth2 → URL Generator** → scopes `bot` + `applications.commands` → bot permissions: *View Channels, Send Messages, Connect, Speak* → open the generated URL and add to your server

**2. Configure**
```bash
cp .env.example .env   # then fill in the 3 required values
```
Set `GUILD_ID` to your server's ID while testing — commands show up instantly instead of in ~1 hour.

**3. Sail**
```bash
docker compose up -d --build
docker compose logs -f bot   # watch for "⚓ CrewDJ aboard"
```

That's it. Join a voice channel and `/play`.

## Architecture — one access panel, exposed plumbing

```
.env                     ← ALL configuration. The one panel you open.
docker-compose.yml       ← two containers: lavalink (audio engine) + bot
lavalink/application.yml ← audio engine config (YouTube via official plugin)
src/index.js             ← boot wiring only
src/commands.js          ← slash command definitions
src/handlers.js          ← what each command does
src/votes.js             ← every voting rule, in one place
```

Lavalink is the same battle-tested audio engine the big bots used — Java service, does the heavy lifting; the bot is a thin Node client. If audio breaks, it's almost always the Lavalink container: `docker compose logs lavalink`.

**Versions (verified live 2026-07-09):** discord.js 14.26.4 · lavalink-client 2.10.3 · Lavalink 4.2.2 · youtube-source plugin 1.18.1 · Node 22.

## When YouTube fights back

YouTube periodically tightens the screws. If searches start failing:
1. Update the plugin version in `lavalink/application.yml` (check [releases](https://github.com/lavalink-devs/youtube-source/releases))
2. `docker compose restart lavalink`
3. Still broken? The plugin README documents OAuth/poToken workarounds
4. Or flip `SEARCH_PLATFORM=scsearch` in `.env` and run on SoundCloud

## Roadmap ideas
- Persistent playlists per server (drop-in: Redis queue store, `lavalink-client` supports it natively)
- Button-based voting on the now-playing message instead of typed commands
- A `/veto` for the server owner, because every ship needs a captain
