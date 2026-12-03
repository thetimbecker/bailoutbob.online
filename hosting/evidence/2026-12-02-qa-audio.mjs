import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const rate = 8000;
function resample(input, sourceRate) {
  const stride = sourceRate / rate;
  return Float64Array.from({ length: Math.floor((input.length - 1) / stride) }, (_, index) => {
    const position = index * stride;
    const left = Math.floor(position);
    return input[left] + (input[left + 1] - input[left]) * (position - left);
  });
}

function readWav(buffer) {
  let format;
  let data;
  for (let offset = 12; offset + 8 <= buffer.length;) {
    const name = buffer.toString('ascii', offset, offset + 4);
    const length = buffer.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (name === 'fmt ') format = buffer.subarray(start, start + length);
    if (name === 'data') data = buffer.subarray(start, start + length);
    offset = start + length + (length % 2);
  }
  if (!format || !data || format.readUInt16LE(0) !== 1) throw new Error('Expected a PCM WAV');
  const channels = format.readUInt16LE(2);
  const sourceRate = format.readUInt32LE(4);
  const bits = format.readUInt16LE(14);
  if (bits !== 8 && bits !== 16) throw new Error('Expected 8-bit or 16-bit PCM');
  const width = bits / 8;
  const frameSize = width * channels;
  const pcm = Float64Array.from({ length: Math.floor(data.length / frameSize) }, (_, frame) => {
    let sum = 0;
    for (let channel = 0; channel < channels; channel++) {
      const index = frame * frameSize + channel * width;
      sum += bits === 8 ? data[index] - 128 : data.readInt16LE(index);
    }
    return sum / channels;
  });
  return { pcm: resample(pcm, sourceRate), sourceRate, channels, bits, durationMs: Math.round(1000 * pcm.length / sourceRate) };
}

function peakCorrelation(probe, source) {
  const mean = probe.reduce((sum, value) => sum + value, 0) / probe.length;
  const centered = probe.map(value => value - mean);
  const energy = centered.reduce((sum, value) => sum + value * value, 0);
  let best = 0;
  for (let start = 0; start + probe.length < source.length; start++) {
    let dot = 0;
    let sum = 0;
    let squares = 0;
    for (let index = 0; index < probe.length; index++) {
      const value = source[start + index];
      dot += centered[index] * value;
      sum += value;
      squares += value * value;
    }
    const variance = squares - sum * sum / probe.length;
    if (variance > 0) best = Math.max(best, Math.abs(dot) / Math.sqrt(energy * variance));
  }
  return Number(best.toFixed(3));
}

const sourceDirectory = resolve('bailobob-aol');
const wavNames = (await readdir(sourceDirectory)).filter(name => /\.wav$/i.test(name));
const sources = await Promise.all(wavNames.map(async name => ({ name, ...readWav(await readFile(resolve(sourceDirectory, name))) })));
console.log(JSON.stringify(sources.map(({ pcm, ...metadata }) => metadata)));

for (const file of process.argv.slice(2)) {
  const report = JSON.parse(await readFile(resolve(file), 'utf8'));
  for (const [event, at] of report.marks) {
    const next = report.marks.find(([, time]) => time > at);
    const end = next ? Math.min(at + 2100, next[1]) : at + 2100;
    const phase = report.points.filter(([time]) => time >= at && time < end);
    const peak = (node) => Number(Math.max(0, ...phase.filter(([, type]) => type === node).map(([, , , rms]) => rms)).toFixed(6));
    const chunks = (report.samples || []).filter(([time, type]) => time >= at && time < end && type === 'GainNode');
    const matches = [];
    if (event.includes('give-up') || event.startsWith('right-')) {
      for (const [time, , sourceRate, values] of chunks.slice(0, 5)) {
        const probe = resample(values, sourceRate);
        const [best] = sources.map(({ name, pcm }) => ({ name, correlation: peakCorrelation(probe, pcm) }))
          .sort((a, b) => b.correlation - a.correlation);
        if (best.correlation >= 0.8) matches.push({ time, ...best });
      }
    }
    console.log(JSON.stringify({ file, event, at, end, preGainPeakRms: peak('ScriptProcessorNode'),
      postGainPeakRms: peak('GainNode'), postGainChunks: chunks.length, matches }));
  }
}
