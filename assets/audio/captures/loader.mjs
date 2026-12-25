// Short recorded transients; continuous RPM- and load-driven voices mix separately.
const bankUrl = new URL('./vehicle-events.wav', import.meta.url);
const bankSeconds = .864;
const shiftClips = [[0, .224], [.224, .220]];
const turboClip = [.444, .420];
const unit = value => Number.isFinite(value) ? Math.max(0, Math.min(value, 1)) : 0;

export function mountVehicleCaptures(ctx, output) {
  let bank, request, controller, disposed = false, variant = 0;
  const playing = new Map();

  function start() {
    if (disposed) return Promise.resolve();
    if (!request) {
      controller = new AbortController();
      request = (async () => {
        try {
          const response = await fetch(bankUrl, { signal: controller.signal });
          if (!response.ok) return;
          const decoded = await ctx.decodeAudioData(await response.arrayBuffer());
          if (!disposed && decoded.numberOfChannels === 1 &&
              Math.abs(decoded.duration - bankSeconds) < 1 / decoded.sampleRate) {
            bank = decoded;
          }
        } catch {
          // Live synthesis still supplies shifts and compressor response.
        }
      })();
    }
    return request;
  }

  function play(kind, [offset, duration], strength, inside, playbackRate) {
    strength = unit(strength);
    if (!bank || strength === 0 || playing.has(kind)) return false;
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const shifting = kind === 'shift';
    source.buffer = bank;
    source.playbackRate.value = playbackRate;
    filter.type = 'lowpass';
    filter.frequency.value = inside ? (shifting ? 4700 : 1950) : (shifting ? 3050 : 8400);
    filter.Q.value = .71;
    gain.gain.value = strength * (shifting ? (inside ? .23 : .10) : (inside ? .09 : .22));
    source.connect(filter);
    filter.connect(gain);
    gain.connect(output);

    const cleanup = () => {
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
      playing.delete(kind);
    };
    source.onended = cleanup;
    playing.set(kind, { source, cleanup });
    source.start(ctx.currentTime, offset, duration);
    return true;
  }

  return {
    start,
    shift(strength, inside = false) {
      const played = play('shift', shiftClips[variant], strength, inside, variant ? 1.04 : 1);
      if (played) variant = 1 - variant;
      return played;
    },
    release(strength, inside = false) {
      return play('release', turboClip, strength, inside, .90 + .12 * unit(strength));
    },
    dispose() {
      disposed = true;
      controller?.abort();
      bank = null;
      for (const { source, cleanup } of playing.values()) {
        source.onended = null;
        source.stop();
        cleanup();
      }
    },
  };
}
