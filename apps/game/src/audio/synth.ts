// All audio is generated locally. A single master controls every path.
export function makeMix(context: AudioContext) {
  const gain = (value: number) => {
    const node = context.createGain();
    node.gain.value = value;
    return node;
  };
  const output = gain(0);
  output.connect(context.destination);
  const ambience = gain(1),
    effects = gain(1);
  ambience.connect(output);
  effects.connect(output);
  const sources = new Set<AudioScheduledSourceNode>();
  function start(node: AudioScheduledSourceNode, duration?: number) {
    sources.add(node);
    node.onended = () => {
      sources.delete(node);
      node.disconnect();
    };
    node.start();
    if (duration) node.stop(context.currentTime + duration);
  }
  let seed = 42;
  const noise = context.createBuffer(
    1,
    context.sampleRate * 3,
    context.sampleRate,
  );
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = seed / 2147483648 - 1;
  }
  function pan(value: number, target: AudioNode) {
    const source = context.createStereoPanner();
    source.pan.value = value;
    source.connect(target);
    return source;
  }
  function rustle(target: AudioNode, hz: number, duration?: number) {
    const src = context.createBufferSource(),
      filter = context.createBiquadFilter();
    src.buffer = noise;
    src.loop = !duration;
    filter.type = "bandpass";
    filter.Q.value = 0.63;
    filter.frequency.value = hz;
    src.connect(filter).connect(target);
    start(src, duration);
    return filter;
  }
  const wind = gain(0),
    water = gain(0),
    falls = pan(0, ambience);
  wind.connect(ambience);
  water.connect(falls);
  const breeze = rustle(wind, 300);
  rustle(water, 1250);
  rustle(water, 4500);
  function envelope(
    target: AudioNode,
    duration: number,
    amount: number,
    attack: number,
  ) {
    const env = gain(0),
      now = context.currentTime;
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(amount, now + attack);
    env.gain.exponentialRampToValueAtTime(0.00001, now + duration);
    env.connect(target);
    return env;
  }
  function note(
    target: AudioNode,
    hz: number,
    end: number,
    seconds: number,
    level: number,
    attack = 0.012,
  ) {
    const tone = context.createOscillator();
    tone.frequency.setValueAtTime(hz, context.currentTime);
    tone.frequency.exponentialRampToValueAtTime(
      end,
      context.currentTime + seconds * 0.74,
    );
    tone.connect(envelope(target, seconds, level, attack));
    start(tone, seconds);
  }
  const distant = pan(0, effects);
  function smooth(param: AudioParam, value: number) {
    param.setTargetAtTime(value, context.currentTime, 0.055);
  }
  return {
    update(
      volume: { muted: boolean; ambient: number; effects: number },
      pan: number,
      range: number,
      speed: number,
    ) {
      const time = context.currentTime;
      output.gain.value = volume.muted ? 0 : 0.62;
      ambience.gain.value = volume.ambient / 100;
      effects.gain.value = volume.effects / 100;
      smooth(falls.pan, pan);
      smooth(water.gain, 0.27 / (1 + (range / 7) ** 2));
      smooth(
        wind.gain,
        0.12 + Math.min(speed, 7) * 0.021 + 0.02 * Math.sin(time * 1.3),
      );
      smooth(breeze.frequency, 300 + 100 * Math.sin(time * 0.56) + speed * 70);
    },
    step(surface: "wood" | "grass", foot: "left" | "right") {
      const target = pan(foot === "left" ? -0.11 : 0.11, effects);
      const wood = surface === "wood",
        pitch = foot === "left" ? 1 : 0.94;
      rustle(
        envelope(target, 0.14, wood ? 0.16 : 0.31, 0.008),
        wood ? 920 : 2250,
        0.14,
      );
      note(
        target,
        (wood ? 221 : 116) * pitch,
        wood ? 152 : 65,
        0.18,
        wood ? 0.18 : 0.09,
      );
      if (wood) note(target, 423 * pitch, 371, 0.11, 0.058);
    },
    chirp(direction: number) {
      const target = pan(direction, effects);
      note(target, 759, 1410, 0.25, 0.093, 0.04);
      note(target, 1460, 2500, 0.22, 0.028, 0.04);
    },
    orientCall(value: number) {
      smooth(distant.pan, value);
    },
    call(direction: number) {
      distant.pan.value = direction;
      const target = distant;
      for (const [hz, level] of [
        [92, 0.34],
        [185, 0.18],
        [276, 0.094],
        [463, 0.036],
      ])
        note(target, hz, hz * 0.71, 3.6, level, 0.66);
    },
    get level() {
      return output.gain.value;
    },
    get count() {
      return sources.size;
    },
    silence() {
      output.gain.value = 0;
      // Discard short sounds, including a call interrupted by pause.
      for (const node of sources)
        if (!(node instanceof AudioBufferSourceNode && node.loop)) {
          node.stop();
          node.disconnect();
          sources.delete(node);
        }
    },
    dispose() {
      output.disconnect();
      for (const src of sources) {
        src.stop();
        src.disconnect();
      }
      sources.clear();
      void context.close().catch(() => {});
    },
  };
}
