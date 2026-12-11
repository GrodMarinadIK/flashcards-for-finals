// Text-to-speech, offered only when the browser has a Kazakh voice.
const synth = typeof speechSynthesis === 'undefined' ? undefined : speechSynthesis;
const find = () => synth?.getVoices().find((v) => v.lang.toLowerCase().startsWith('kk'));

export const speech = $state({ available: !!find() });
synth?.addEventListener?.('voiceschanged', () => (speech.available = !!find()));

export function speak(text: string) {
  const voice = find();
  if (!synth || !voice) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  synth.cancel();
  synth.speak(utterance);
}
