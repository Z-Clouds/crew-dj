// ============================================================
// votes.js — THE access panel for all voting logic.
// Every rule about how democracy works in the queue lives HERE
// and only here. Change thresholds, change sorting, change
// requester privileges — one file, one juncture.
// ============================================================

// ---- Vote-skip state (per guild, reset every new track) ----
const skipVotes = new Map(); // guildId -> Set<userId>

function resetSkipVotes(guildId) {
  skipVotes.delete(guildId);
}

/**
 * Register a skip vote. Returns { count, needed, passed }.
 * Threshold: majority (>=50%) of non-bot humans in the voice channel.
 * The person who requested the current track can skip instantly.
 */
function addSkipVote(guildId, userId, humanListenerCount, isRequester) {
  if (isRequester) return { count: 0, needed: 0, passed: true, instant: true };
  if (!skipVotes.has(guildId)) skipVotes.set(guildId, new Set());
  const voters = skipVotes.get(guildId);
  voters.add(userId);
  const needed = Math.max(1, Math.ceil(humanListenerCount / 2));
  return { count: voters.size, needed, passed: voters.size >= needed, instant: false };
}

// ---- Queue up/down votes (stored ON the track itself) ----
let seqCounter = 0;

/** Call when a track is added: attaches vote storage + stable ordering seq. */
function initTrackVotes(track) {
  track.userData = track.userData || {};
  track.userData.votes = { up: [], down: [] };
  track.userData.seq = ++seqCounter;
  return track;
}

function score(track) {
  const v = track.userData?.votes;
  if (!v) return 0;
  return v.up.length - v.down.length;
}

/**
 * Toggle a user's vote on a track. Voting up removes any down-vote
 * (and vice versa). Voting the same way twice removes the vote.
 * Returns the new score.
 */
function castVote(track, userId, direction) {
  track.userData = track.userData || {};
  if (!track.userData.votes) track.userData.votes = { up: [], down: [] };
  const v = track.userData.votes;
  const mine = direction === "up" ? v.up : v.down;
  const other = direction === "up" ? v.down : v.up;

  const otherIdx = other.indexOf(userId);
  if (otherIdx !== -1) other.splice(otherIdx, 1);

  const mineIdx = mine.indexOf(userId);
  if (mineIdx !== -1) mine.splice(mineIdx, 1); // toggle off
  else mine.push(userId);

  return score(track);
}

/**
 * Re-sort the player's queue: highest score first,
 * ties broken by insertion order (first-come-first-served).
 * Mutates queue.tracks in place, then persists via queue utils.
 */
async function sortQueue(player) {
  player.queue.tracks.sort((a, b) => {
    const diff = score(b) - score(a);
    if (diff !== 0) return diff;
    return (a.userData?.seq ?? 0) - (b.userData?.seq ?? 0);
  });
  await player.queue.utils.save();
}

module.exports = { resetSkipVotes, addSkipVote, initTrackVotes, castVote, score, sortQueue };
