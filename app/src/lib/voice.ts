// Voice guidance: Deepgram Aura TTS with browser speechSynthesis fallback so
// the guided scan keeps talking even if venue wifi or the API key dies.
let ctx: AudioContext | null = null;

// Must be called from a user gesture (button click) to unlock audio playback.
export function ensureAudio(): void {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
}

async function speakDeepgram(text: string): Promise<void> {
  const key = import.meta.env.VITE_DEEPGRAM_API_KEY;
  if (!key || !ctx) throw new Error('no deepgram');
  const res = await fetch('https://api.deepgram.com/v1/speak?model=aura-2-thalia-en', {
    method: 'POST',
    headers: { Authorization: `Token ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw new Error(`deepgram ${res.status}`);
  const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
  await new Promise<void>((resolve) => {
    const src = ctx!.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx!.destination);
    src.onended = () => resolve();
    src.start();
  });
}

function speakBrowser(text: string): Promise<void> {
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.02;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    speechSynthesis.speak(u);
  });
}

export async function speak(text: string): Promise<void> {
  try {
    await speakDeepgram(text);
    console.info('[selene voice] deepgram aura');
  } catch (err) {
    console.warn('[selene voice] falling back to browser TTS:', (err as Error).message);
    await speakBrowser(text);
  }
}
