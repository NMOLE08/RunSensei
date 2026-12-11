const wave = new Uint8Array(256);
const spectrum = new Uint8Array(128);

export function speechMotion(analyser, speaking) {
  if (!analyser) return {level:0,roundness:0};
  analyser.getByteTimeDomainData(wave);
  let squared = 0;
  for (const byte of wave) squared += ((byte-128)/128)**2;
  const level = Math.min(1,Math.sqrt(Math.max(0,Math.sqrt(squared/wave.length)-.012)*5.6));
  if (!speaking || !level) return {level,roundness:0};
  analyser.getByteFrequencyData(spectrum);
  let bass=0, mid=0;
  for (let bin=1;bin<6;bin++) bass+=spectrum[bin];
  for (let bin=6;bin<20;bin++) mid+=spectrum[bin];
  return {level,roundness:Math.max(0,Math.min(1,(bass/5-mid/14)/95))};
}
