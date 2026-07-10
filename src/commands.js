// ============================================================
// commands.js — slash command definitions + registration.
// Add a command here, implement it in handlers.js. That's it.
// ============================================================
const { SlashCommandBuilder } = require("discord.js");

const definitions = [
  new SlashCommandBuilder()
    .setName("play")
    .setDescription("Add a song or playlist to the crew queue")
    .addStringOption(o =>
      o.setName("query").setDescription("Song name, artist, or URL").setRequired(true)),

  new SlashCommandBuilder()
    .setName("skip")
    .setDescription("Vote to skip the current track (requester skips instantly)"),

  new SlashCommandBuilder()
    .setName("vote")
    .setDescription("Vote a queued song up or down — the queue reorders live")
    .addStringOption(o =>
      o.setName("direction").setDescription("up or down").setRequired(true)
        .addChoices({ name: "up 👍", value: "up" }, { name: "down 👎", value: "down" }))
    .addIntegerOption(o =>
      o.setName("position").setDescription("Queue position (see /queue)").setRequired(true).setMinValue(1)),

  new SlashCommandBuilder()
    .setName("queue")
    .setDescription("Show the queue with vote scores"),

  new SlashCommandBuilder()
    .setName("volume")
    .setDescription("Set the volume 1-10, or leave empty to check current")
    .addIntegerOption(o =>
      o.setName("level").setDescription("1 = whisper, 10 = full send").setMinValue(1).setMaxValue(10)),

  new SlashCommandBuilder()
    .setName("nowplaying")
    .setDescription("What's playing right now"),

  new SlashCommandBuilder()
    .setName("autoplay")
    .setDescription("Toggle Spotify-style autoplay when the queue runs dry"),

  new SlashCommandBuilder().setName("pause").setDescription("Pause playback"),
  new SlashCommandBuilder().setName("resume").setDescription("Resume playback"),
  new SlashCommandBuilder().setName("stop").setDescription("Stop, clear the queue, and leave"),
].map(c => c.toJSON());

/**
 * Registers commands. If GUILD_ID is set in .env they register to that one
 * server INSTANTLY (great for testing). Otherwise global (takes up to 1h).
 */
async function registerCommands(client) {
  const guildId = process.env.GUILD_ID;
  if (guildId) {
    const guild = await client.guilds.fetch(guildId);
    await guild.commands.set(definitions);
    console.log(`Slash commands registered to guild ${guild.name} (instant).`);
  } else {
    await client.application.commands.set(definitions);
    console.log("Slash commands registered globally (may take up to 1 hour).");
  }
}

module.exports = { registerCommands };
