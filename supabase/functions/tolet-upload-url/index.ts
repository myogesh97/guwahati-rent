// NEXT-PHASES §2a.7 tolet-upload-url: reserve a board row and hand out two signed upload URLs
// (full + thumb) for the private `tolet` bucket. The browser uploads, then calls submit-tolet.
import { z } from 'npm:zod@3';
import { admin } from '../_shared/supabase.ts';
import { verifyTurnstile } from '../_shared/turnstile.ts';
import { withinRateLimit } from '../_shared/ratelimit.ts';
import { toletLimit } from '../_shared/boost.ts';
import { clientIp, saltedHash } from '../_shared/crypto.ts';
import { inGuwahati, round4, toWkt4 } from '../_shared/geo.ts';
import { fail, ok, preflight, readJson } from '../_shared/http.ts';
import { PRIVATE_BUCKET, pendingPaths } from '../_shared/tolet.ts';
import { TOLET_EXTS } from '../_shared/rules.ts';

// TODO(perf): temporary instrumentation for the slow-upload investigation; remove when done.
console.log('[tolet-timing] tolet-upload-url module (re)loaded at', Date.now());

const Body = z.object({
  turnstileToken: z.string().min(1).max(4096),
  browserId: z.string().min(8).max(100),
  lat: z.number().finite(),
  lng: z.number().finite(),
  ext: z.enum(TOLET_EXTS),
});

Deno.serve(async (req) => {
  const t0 = Date.now(); // TODO(perf): remove after the slow-upload investigation
  const early = preflight(req);
  if (early) return early;

  try {
    const parsed = Body.safeParse(await readJson(req));
    if (!parsed.success) {
      const fields = [...new Set(parsed.error.issues.map((i) => String(i.path[0] ?? 'body')))];
      console.warn('tolet-upload-url validation failed:', fields.join(', '));
      return fail(req, 400, 'Something about this photo upload was not right. Please try again.', { fields });
    }
    const b = parsed.data;
    const ip = clientIp(req);

    let t = Date.now();
    const turnstileOk = await verifyTurnstile(b.turnstileToken, ip);
    console.log(`[tolet-timing] tolet-upload-url: verifyTurnstile ${Date.now() - t}ms`);
    if (!turnstileOk) {
      return fail(req, 403, 'Spam check failed. Please refresh the check and try again.');
    }
    if (!inGuwahati(b.lat, b.lng)) {
      return fail(req, 400, 'That spot is outside Guwahati. Only Guwahati boards are accepted for now.', {
        fields: ['lat', 'lng'],
      });
    }
    // Rate limit after the cheap checks, so a wrong spot doesn't use up the daily quota.
    t = Date.now();
    const limitOk = await withinRateLimit('tolet-upload', ip, b.browserId, await toletLimit(b.browserId, 5));
    console.log(`[tolet-timing] tolet-upload-url: withinRateLimit ${Date.now() - t}ms`);
    if (!limitOk) {
      return fail(req, 429, 'You have added the maximum number of boards for today. Try again tomorrow.');
    }

    const id = crypto.randomUUID();
    const paths = pendingPaths(id, b.ext);
    t = Date.now();
    const { error: insErr } = await admin.from('tolet_boards').insert({
      id,
      status: 'uploading',
      photo_path: paths.full,
      thumb_path: paths.thumb,
      uploader_hash: await saltedHash(b.browserId),
      location: toWkt4(b.lat, b.lng),
    });
    console.log(`[tolet-timing] tolet-upload-url: insert board ${Date.now() - t}ms`);
    if (insErr) throw insErr;

    t = Date.now();
    const bucket = admin.storage.from(PRIVATE_BUCKET);
    const [full, thumb] = await Promise.all([
      bucket.createSignedUploadUrl(paths.full),
      bucket.createSignedUploadUrl(paths.thumb),
    ]);
    console.log(`[tolet-timing] tolet-upload-url: createSignedUploadUrl x2 ${Date.now() - t}ms`);
    if (full.error || thumb.error || !full.data || !thumb.data) {
      // No URLs, no upload: drop the reservation instead of leaving it for the nightly cleanup.
      await admin.from('tolet_boards').delete().eq('id', id);
      throw full.error ?? thumb.error ?? new Error('no signed upload url');
    }

    console.log(`[tolet-timing] tolet-upload-url: TOTAL ${Date.now() - t0}ms`);
    return ok(req, {
      boardId: id,
      lat: round4(b.lat),
      lng: round4(b.lng),
      uploads: { full: full.data.signedUrl, thumb: thumb.data.signedUrl },
    });
  } catch (e) {
    console.log(`[tolet-timing] tolet-upload-url: FAILED after ${Date.now() - t0}ms`);
    console.error('tolet-upload-url failed:', e instanceof Error ? e.message : 'unknown');
    return fail(req, 500, 'Something went wrong on our side. Please try again in a minute.');
  }
});
