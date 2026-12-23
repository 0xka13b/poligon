// Renders sample banks off the main thread.
import { renderShot, renderAction } from './gun-voices.js';
import { renderMech } from './gun-mech.js';
import { outdoorIR, halfIR, indoorIR, smearIR } from './gun-ir.js';
export function run(job) {
  const { sr } = job;
  if (job.kind === 'shot') return renderShot(job.v, job.take, sr); if (job.kind === 'action') return [renderAction(job.v, job.take, sr, job.last)]; if (job.kind === 'mech') return [renderMech(job.m, job.type, job.take, sr)];
  if (job.kind === 'ir') return job.name === 'out' ? halfIR(outdoorIR(sr), job.part, sr) : job.name === 'in' ? indoorIR(sr) : [smearIR(sr, job.dur, job.seed)]; return [];
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = ({ data }) => { let ch = null; try { ch = run(data); } catch (e) { console.error('[gun-worker]', e); } self.postMessage({ id: data.id, ch }, ch ? ch.map((c) => c.buffer) : []); };
