// NEXT-PHASES §2a.7 submit-tolet: after both files are uploaded, check them and queue the board
// for review (status 'uploading' -> 'pending'). Nothing is public until an admin approves it.
// Needs `consent: true` (PHASE-2C §2c.2-C). Boards have no public text fields any more (2a), so
// there is nothing for the PII filter here; an upload never finished stays 'uploading' and
// tolet-maintenance deletes it.
import { z } from 'npm:zod@3';
import { admin } from '../_shared/supabase.ts';
import { withinRateLimit } from '../_shared/ratelimit.ts';
import { toletLimit } from '../_shared/boost.ts';
import { clientIp, safeEqual, saltedHash } from '../_shared/crypto.ts';
import { fail, ok, preflight, readJson } from '../_shared/http.ts';
import { requireConsent } from '../_shared/consent.ts';
import { PRIVATE_BUCKET } from '../_shared/tolet.ts';
import { inspectImage } from '../_shared/image-check.ts';
import { TOLET_MAX_BYTES, TOLET_MIME } from '../_shared/rules.ts';

// TODO(perf): temporary instrumentation for the slow-upload investigation; remove when done.
console.log('[tolet-timing] submit-tolet module (re)loaded at', Date.now());

const Body = z.object({
  boardId: z.string().uuid(),
  browserId: z.string().min(8).max(100),
});

const MAX_AGE_MS = 30 * 60 * 1000;
const ALLOWED_MIME = Object.values(TOLET_MIME);

Deno.serve(async (req) => {
  const t0 = Date.now(); // TODO(perf): remove after the slow-upload investigation
  const early = preflight(req);
  if (early) return early;

  try {
    const raw = await readJson(req);
    const noConsent = requireConsent(req, raw);
    if (noConsent) return noConsent;
    const parsed = Body.safeParse(raw);
    if (!parsed.success) {
      const fields = [...new Set(parsed.error.issues.map((i) => String(i.path[0] ?? 'body')))];
      console.warn('submit-tolet validation failed:', fields.join(', '));
      return fail(req, 400, 'Something about this upload was not right. Please try again.', { fields });
    }
    const { boardId, browserId } = parsed.data;

    let t = Date.now();
    const { data: board, error } = await admin
      .from('tolet_boards')
      .select('id, status, created_at, uploader_hash, photo_path, thumb_path')
      .eq('id', boardId)
      .maybeSingle();
    console.log(`[tolet-timing] submit-tolet: select board ${Date.now() - t}ms`);
    if (error) throw error;

    // Same answer for "no such board", "not yours" and "already submitted", so ids can't be probed.
    const mine =
      board &&
      board.status === 'uploading' &&
      board.uploader_hash &&
      safeEqual(board.uploader_hash, await saltedHash(browserId));
    if (!mine) return fail(req, 403, 'This upload can no longer be finished. Please start again.');
    if (Date.now() - new Date(board.created_at).getTime() > MAX_AGE_MS) {
      return fail(req, 410, 'This upload took too long and expired. Please start again.');
    }

    // Both files must exist, be small enough and be images (the bucket enforces this too).
    t = Date.now();
    const { data: files, error: listErr } = await admin.storage
      .from(PRIVATE_BUCKET)
      .list(`pending/${boardId}`, { limit: 10 });
    console.log(`[tolet-timing] submit-tolet: storage.list ${Date.now() - t}ms`);
    if (listErr) throw listErr;
    for (const path of [board.photo_path, board.thumb_path]) {
      const name = String(path).split('/').pop();
      const f = files?.find((x) => x.name === name);
      const size = Number(f?.metadata?.size ?? NaN);
      const mime = String(f?.metadata?.mimetype ?? '');
      if (!f || !(size > 0) || size > TOLET_MAX_BYTES || !ALLOWED_MIME.includes(mime)) {
        return fail(req, 400, 'The photo did not finish uploading. Please try again.', {
          fields: [name === String(board.photo_path).split('/').pop() ? 'full' : 'thumb'],
        });
      }
    }

    // The bytes must really be the declared image type and carry no GPS/XMP metadata (the browser
    // strips it; this catches a client that didn't). A rejected board stays 'uploading' and
    // tolet-maintenance deletes it and its files after 2 hours.
    // TODO(perf): this loop downloads+inspects the two files one after another; timed below to
    // confirm (or rule out) that as a cause before changing it to Promise.all.
    t = Date.now();
    for (const path of [board.photo_path, board.thumb_path]) {
      const tFile = Date.now();
      const { data: blob, error: dlErr } = await admin.storage.from(PRIVATE_BUCKET).download(path);
      const tDownload = Date.now() - tFile;
      if (dlErr || !blob) throw dlErr ?? new Error('download returned nothing');
      const ext = String(path).endsWith('.webp') ? 'webp' : 'jpg';
      const tInspect0 = Date.now();
      const verdict = inspectImage(new Uint8Array(await blob.arrayBuffer()), ext);
      console.log(
        `[tolet-timing] submit-tolet: download ${path === board.photo_path ? 'full' : 'thumb'} ${tDownload}ms, inspect ${Date.now() - tInspect0}ms`,
      );
      if (verdict !== 'ok') {
        console.warn(`submit-tolet: rejected upload (${verdict})`);
        return fail(req, 400, 'This photo could not be accepted. Please take or choose it again.', {
          fields: [path === board.photo_path ? 'full' : 'thumb'],
        });
      }
    }
    console.log(`[tolet-timing] submit-tolet: download+inspect loop TOTAL ${Date.now() - t}ms`);

    t = Date.now();
    const limitOk = await withinRateLimit('submit-tolet', clientIp(req), browserId, await toletLimit(browserId, 10));
    console.log(`[tolet-timing] submit-tolet: withinRateLimit ${Date.now() - t}ms`);
    if (!limitOk) {
      return fail(req, 429, 'Too many boards today. Try again tomorrow.');
    }

    t = Date.now();
    const { data: updated, error: upErr } = await admin
      .from('tolet_boards')
      .update({ status: 'pending', consented_at: new Date().toISOString() })
      .eq('id', boardId)
      .eq('status', 'uploading') // a double tap can't submit twice
      .select('id');
    console.log(`[tolet-timing] submit-tolet: update board ${Date.now() - t}ms`);
    if (upErr) throw upErr;
    if (!updated?.length) return fail(req, 409, 'This board was already submitted.');

    console.log(`[tolet-timing] submit-tolet: TOTAL ${Date.now() - t0}ms`);
    return ok(req, { boardId });
  } catch (e) {
    console.log(`[tolet-timing] submit-tolet: FAILED after ${Date.now() - t0}ms`);
    console.error('submit-tolet failed:', e instanceof Error ? e.message : 'unknown');
    return fail(req, 500, 'Something went wrong on our side. Please try again in a minute.');
  }
});
