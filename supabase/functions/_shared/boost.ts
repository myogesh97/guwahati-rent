// Temporary higher To-Let limit for one browser. Off unless both secrets are set:
//   TOLET_BOOST_HASH   tolet_boards.uploader_hash of that browser
//   TOLET_BOOST_UNTIL  ISO time with offset; the boost ends by itself after it
import { safeEqual, saltedHash } from './crypto.ts';

export async function toletLimit(browserId: string, normal: number): Promise<number> {
  const hash = Deno.env.get('TOLET_BOOST_HASH');
  const until = Date.parse(Deno.env.get('TOLET_BOOST_UNTIL') ?? '');
  if (!hash || !(Date.now() < until)) return normal;
  return safeEqual(await saltedHash(browserId), hash) ? 100 : normal;
}
