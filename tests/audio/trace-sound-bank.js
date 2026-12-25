// Browser-only instrumentation for the downloaded Sound samples. Keep the
// provenance of buffers sliced from each decoded bank without reading PCM.
(() => {
  const fetchAsset = window.fetch;
  const decode = BaseAudioContext.prototype.decodeAudioData;
  const create = BaseAudioContext.prototype.createBuffer;
  const read = AudioBuffer.prototype.getChannelData;
  const start = AudioBufferSourceNode.prototype.start;
  const downloaded = new WeakMap();
  const decoded = new WeakMap();
  const pendingSlice = new WeakMap();
  const slices = new WeakMap();
  const scheduled = [];

  window.fetch = async function (input, ...options) {
    const response = await fetchAsset.call(this, input, ...options);
    const url = new URL(input instanceof Request ? input.url : input, location.href);
    if (url.origin === location.origin && url.pathname.startsWith('/assets/audio/sound/')) {
      const arrayBuffer = response.arrayBuffer.bind(response);
      response.arrayBuffer = async () => {
        const bytes = await arrayBuffer();
        downloaded.set(bytes, url.pathname);
        return bytes;
      };
    }
    return response;
  };

  BaseAudioContext.prototype.decodeAudioData = function (bytes, ...callbacks) {
    const path = downloaded.get(bytes);
    const result = decode.call(this, bytes, ...callbacks);
    if (!path) return result;
    return result.then(buffer => {
      decoded.set(buffer, {path, context: this, nextSlice: 0});
      return buffer;
    });
  };

  AudioBuffer.prototype.getChannelData = function (channel) {
    const bank = decoded.get(this);
    if (bank) pendingSlice.set(bank.context, bank);
    return read.call(this, channel);
  };

  BaseAudioContext.prototype.createBuffer = function (...args) {
    const buffer = create.call(this, ...args);
    const bank = pendingSlice.get(this);
    if (bank) {
      pendingSlice.delete(this);
      slices.set(buffer, {path: bank.path, slice: bank.nextSlice++});
    }
    return buffer;
  };

  AudioBufferSourceNode.prototype.start = function (...args) {
    const result = start.apply(this, args);
    const sample = slices.get(this.buffer);
    if (sample) {
      const {currentTime, sampleRate} = this.context;
      const startTime = Math.max(currentTime, args[0] ?? currentTime);
      scheduled.push({...sample, loop: this.loop, duration: this.buffer.duration,
        capturedFrame: Math.round(currentTime * sampleRate), startFrame: Math.round(startTime * sampleRate)});
    }
    return result;
  };

  window.fleetBankTrace = scheduled;
})();
