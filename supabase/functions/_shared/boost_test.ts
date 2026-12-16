// Deno unit tests for the temporary To-Let boost (see boost.ts).
// Run: npm run test:deno   (= deno test --allow-env supabase/functions)
import { assertEquals } from 'jsr:@std/assert@1';
import { saltedHash } from './crypto.ts';
import { toletLimit } from './boost.ts';

const setBoost = async (browserId: string, untilOffsetMs: number) => {
  Deno.env.set('HASH_SALT', 'test-salt');
  Deno.env.set('TOLET_BOOST_HASH', await saltedHash(browserId));
  Deno.env.set('TOLET_BOOST_UNTIL', new Date(Date.now() + untilOffsetMs).toISOString());
};

const clearBoost = () => {
  Deno.env.delete('HASH_SALT');
  Deno.env.delete('TOLET_BOOST_HASH');
  Deno.env.delete('TOLET_BOOST_UNTIL');
};

Deno.test('toletLimit: normal limit when no boost secrets are set', async () => {
  clearBoost();
  assertEquals(await toletLimit('anyone', 5), 5);
});

Deno.test('toletLimit: boosted browser gets 100, others stay at the normal limit', async () => {
  await setBoost('boosted-browser', 60_000);
  try {
    assertEquals(await toletLimit('boosted-browser', 5), 100);
    assertEquals(await toletLimit('someone-else', 5), 5);
  } finally {
    clearBoost();
  }
});

Deno.test('toletLimit: expired boost falls back to the normal limit even for the right browser', async () => {
  await setBoost('boosted-browser', -1);
  try {
    assertEquals(await toletLimit('boosted-browser', 5), 5);
  } finally {
    clearBoost();
  }
});
