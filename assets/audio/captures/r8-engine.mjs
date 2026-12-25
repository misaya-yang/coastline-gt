// Exhaust texture from an author-recorded R8. Playback keys use the game's V10
// firing order, with frequencies derived from stable harmonics in the source.
export const R8_CAPTURE = Object.freeze({
  url: new URL('./r8-engine.wav', import.meta.url).href,
  sampleRate: 24000,
  pulsesPerRev: 5,
  anchors: Object.freeze([
    [157.299689, 0, 6103],
    [230.179028, 6103, 6256],
    [272.993175, 12359, 6154],
    [338.770389, 18513, 6376],
  ].map(Object.freeze)),
});
