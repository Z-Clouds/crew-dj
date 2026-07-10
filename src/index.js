// ============================================================
// index.js — boot wiring ONLY. Discord client + Lavalink node.
// Commands: commands.js | Command logic: handlers.js | Voting: votes.js
// All config comes from .env — that's the single access panel.
// ============================================================
require("dotenv").config();
const { Client, GatewayIntentBits, Events } = require("discord.js");
const { LavalinkManager } = require("lavalink-client");
const { registerCommands } = require("./commands");
const { handleCommand } = require("./handlers");
const { resetSkipVotes } = require("./votes");
const { autoPlayFunction } = require("./autoplay");

for (const key of ["DISCORD_TOKEN", "CLIENT_ID", "LAVALINK_PASSWORD"]) {
  if (!process.env[key]) { console.error(`Missing ${key} in .env — see .env.example`); process.exit(1); }
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
});

client.lavalink = new LavalinkManager({
  nodes: [{
    id: "main",
    host: process.env.LAVALINK_HOST || "localhost",
    port: Number(process.env.LAVALINK_PORT || 2333),
    authorization: process.env.LAVALINK_PASSWORD,
  }],
  sendToShard: (guildId, payload) => client.guilds.cache.get(guildId)?.shard?.send(payload),
  autoSkip: true,
  client: { id: process.env.CLIENT_ID, username: "CrewDJ" },
  playerOptions: {
    defaultSearchPlatform: process.env.SEARCH_PLATFORM || "ytsearch",
    onEmptyQueue: {
      destroyAfterMs: 5 * 60 * 1000, // leave VC after 5 idle minutes
      autoPlayFunction,              // Spotify-style: queue related songs when dry
    },
  },
});

// Discord -> Lavalink voice plumbing
client.on("raw", d => client.lavalink.sendRawData(d));

client.once(Events.ClientReady, async () => {
  await client.lavalink.init({ id: client.user.id, username: client.user.username });
  await registerCommands(client);
  console.log(`⚓ CrewDJ aboard as ${client.user.tag}`);
});

// ---- Lavalink events ----
client.lavalink.on("trackStart", (player, track) => {
  resetSkipVotes(player.guildId); // fresh democracy every song
  client.channels.cache.get(player.textChannelId)
    ?.send(`🎵 Now playing: **${track.info.title}** — requested by **${track.requester?.username ?? "the crew"}**`)
    .catch(() => {});
});

client.lavalink.on("queueEnd", (player) => {
  client.channels.cache.get(player.textChannelId)
    ?.send("Queue's dry. `/play` something — I'll wait 5 minutes, then weigh anchor.")
    .catch(() => {});
});

client.lavalink.nodeManager.on("connect", node => console.log(`Lavalink node "${node.id}" connected.`));
client.lavalink.nodeManager.on("error", (node, err) => console.error(`Lavalink node "${node.id}" error:`, err?.message ?? err));

// ---- Slash command routing ----
client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand() || !interaction.inGuild()) return;
  try {
    await handleCommand(client, interaction);
  } catch (err) {
    console.error(`[${interaction.commandName}]`, err);
    const msg = { content: "Something broke below decks. Check the bot logs.", ephemeral: true };
    (interaction.deferred || interaction.replied)
      ? interaction.editReply(msg).catch(() => {})
      : interaction.reply(msg).catch(() => {});
  }
});

client.login(process.env.DISCORD_TOKEN);
