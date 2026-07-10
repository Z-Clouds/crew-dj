// ============================================================
// autoplay.js — Spotify-style "keep it rolling."
// When the queue runs dry, seed YouTube's radio mix from the
// last track and quietly queue up the next few songs.
// Toggle per-server with /autoplay. All autoplay rules live HERE.
// ============================================================
const { initTrackVotes } = require("./votes");

const AUTOPLAY_BATCH = 3; // how many related songs to add at a time

/**
 * Called by lavalink-client right before "queueEnd" fires.
 * If it adds tracks, playback continues seamlessly.
 */
async function autoPlayFunction(player, lastTrack) {
  if (player.get("autoplay_off")) return; // ON by default, /autoplay toggles
  if (!lastTrack?.info?.identifier) return;

  const id = lastTrack.info.identifier;
  // YouTube "radio" playlist: related songs seeded by the last track
  const res = await player
    .search({ query: `https://www.youtube.com/watch?v=${id}&list=RD${id}` }, lastTrack.requester)
    .catch(() => null);
  if (!res?.tracks?.length) return;

  const picks = res.tracks
    .filter(t => t.info.identifier !== id) // don't replay the seed
    .slice(0, AUTOPLAY_BATCH)
    .map(initTrackVotes);

  if (picks.length) await player.queue.add(picks);
}

module.exports = { autoPlayFunction };
