// ============================================================
// handlers.js — one function per slash command.
// All Discord-interaction plumbing lives here; all voting rules
// live in votes.js; all boot wiring lives in index.js.
// ============================================================
const { addSkipVote, initTrackVotes, castVote, score, sortQueue } = require("./votes");

function fmtDuration(ms) {
  if (!ms || ms < 0) return "live";
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Non-bot humans in the player's voice channel. */
function humanListeners(client, player) {
  const vc = client.channels.cache.get(player.voiceChannelId);
  if (!vc) return 1;
  return Math.max(1, vc.members.filter(m => !m.user.bot).size);
}

/** Guard: user must be in a voice channel (and the bot's channel, if playing). */
function requireVoice(interaction, player) {
  const vcId = interaction.member?.voice?.channelId;
  if (!vcId) return "Hop in a voice channel first, sailor.";
  if (player && player.voiceChannelId && player.voiceChannelId !== vcId)
    return "You need to be in **my** voice channel to run that.";
  return null;
}

async function handleCommand(client, interaction) {
  const { commandName: cmd, guildId } = interaction;
  let player = client.lavalink.getPlayer(guildId);

  // ---------- /play ----------
  if (cmd === "play") {
    const err = requireVoice(interaction, player);
    if (err) return interaction.reply({ content: err, ephemeral: true });
    await interaction.deferReply();

    if (!player) {
      player = client.lavalink.createPlayer({
        guildId,
        voiceChannelId: interaction.member.voice.channelId,
        textChannelId: interaction.channelId,
        selfDeaf: true,
        volume: 80,
      });
    }
    if (!player.connected) await player.connect();

    const query = interaction.options.getString("query", true);
    const res = await player.search({ query }, interaction.user);

    if (!res || !res.tracks?.length)
      return interaction.editReply(`No results for \`${query}\`. Try different words or a direct link.`);

    if (res.loadType === "playlist") {
      res.tracks.forEach(initTrackVotes);
      await player.queue.add(res.tracks);
      await interaction.editReply(
        `📼 Queued playlist **${res.playlist?.title ?? "playlist"}** — ${res.tracks.length} tracks. Crew, start voting with \`/vote\`.`);
    } else {
      const track = initTrackVotes(res.tracks[0]);
      await player.queue.add(track);
      await interaction.editReply(
        `➕ Queued **${track.info.title}** \`${fmtDuration(track.info.duration)}\` at position **#${player.queue.tracks.length}**.`);
    }

    if (!player.playing && !player.paused) await player.play();
    return;
  }

  // ---------- everything below needs an active player ----------
  if (!player || (!player.queue.current && !player.queue.tracks.length))
    return interaction.reply({ content: "Nothing's playing. Kick things off with `/play`.", ephemeral: true });

  // ---------- /skip (vote skip) ----------
  if (cmd === "skip") {
    const err = requireVoice(interaction, player);
    if (err) return interaction.reply({ content: err, ephemeral: true });

    const current = player.queue.current;
    const isRequester = current?.requester?.id === interaction.user.id;
    const result = addSkipVote(guildId, interaction.user.id, humanListeners(client, player), isRequester);

    if (result.passed) {
      const title = current?.info?.title ?? "track";
      await interaction.reply(result.instant
        ? `⏭️ **${title}** skipped by its requester.`
        : `⏭️ Vote passed (${result.count}/${result.needed}) — skipping **${title}**.`);
      return player.skip();
    }
    return interaction.reply(`🗳️ Skip vote: **${result.count}/${result.needed}**. More votes needed.`);
  }

  // ---------- /vote up|down <position> ----------
  if (cmd === "vote") {
    const err = requireVoice(interaction, player);
    if (err) return interaction.reply({ content: err, ephemeral: true });

    const direction = interaction.options.getString("direction", true);
    const pos = interaction.options.getInteger("position", true);
    const track = player.queue.tracks[pos - 1];
    if (!track)
      return interaction.reply({ content: `No track at position ${pos}. Check \`/queue\`.`, ephemeral: true });

    const newScore = castVote(track, interaction.user.id, direction);
    await sortQueue(player);
    const newPos = player.queue.tracks.indexOf(track) + 1;
    return interaction.reply(
      `${direction === "up" ? "👍" : "👎"} **${track.info.title}** → score **${newScore}**, now position **#${newPos}**.`);
  }

  // ---------- /queue ----------
  if (cmd === "queue") {
    const current = player.queue.current;
    const lines = [];
    if (current)
      lines.push(`▶️ **${current.info.title}** \`${fmtDuration(current.info.duration)}\` — requested by ${current.requester?.username ?? "?"}`);
    player.queue.tracks.slice(0, 10).forEach((t, i) => {
      const s = score(t);
      const badge = s > 0 ? `+${s}` : `${s}`;
      lines.push(`\`#${i + 1}\` [${badge}] **${t.info.title}** \`${fmtDuration(t.info.duration)}\``);
    });
    if (player.queue.tracks.length > 10) lines.push(`…and ${player.queue.tracks.length - 10} more.`);
    return interaction.reply(lines.join("\n") || "Queue is empty.");
  }

  // ---------- /volume (1-10 knob; each step = 10% under the hood) ----------
  if (cmd === "volume") {
    const level = interaction.options.getInteger("level");
    if (level === null)
      return interaction.reply(`🔊 Volume is at **${Math.round(player.volume / 10)}/10**.`);
    const err = requireVoice(interaction, player);
    if (err) return interaction.reply({ content: err, ephemeral: true });
    await player.setVolume(level * 10);
    return interaction.reply(`🔊 Volume set to **${level}/10** ${level >= 9 ? "— full send 🔥" : ""}`);
  }

  // ---------- /nowplaying ----------
  if (cmd === "nowplaying") {
    const c = player.queue.current;
    if (!c) return interaction.reply({ content: "Nothing playing.", ephemeral: true });
    return interaction.reply(
      `▶️ **${c.info.title}** by **${c.info.author}** \`${fmtDuration(player.position)} / ${fmtDuration(c.info.duration)}\``);
  }

  // ---------- /autoplay (on by default; stored per-player) ----------
  if (cmd === "autoplay") {
    const nowOff = !player.get("autoplay_off");
    player.set("autoplay_off", nowOff);
    return interaction.reply(nowOff
      ? "📻 Autoplay **off** — when the queue ends, silence."
      : "📻 Autoplay **on** — when the queue runs dry, I'll keep spinning related tracks.");
  }

  // ---------- /pause /resume /stop ----------
  if (cmd === "pause") { await player.pause(); return interaction.reply("⏸️ Paused."); }
  if (cmd === "resume") { await player.resume(); return interaction.reply("▶️ Resumed."); }
  if (cmd === "stop") {
    await player.destroy("Stopped by user");
    return interaction.reply("🛑 Stopped, queue cleared, leaving the channel. o7");
  }
}

module.exports = { handleCommand };
