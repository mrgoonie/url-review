import assert from "node:assert/strict";
import test from "node:test";
import axios from "axios";

import { clientEnv, env } from "@/env";
import { getTwitterReplies, hasTwitterRepliesKey } from "@/lib/scrape/get-twitter-replies";

test("the optional replies key stays server-side and only goes to the selected host", async (t) => {
  const saved = { BLIPBIRD_API_KEY: env.BLIPBIRD_API_KEY, TWITTER_API_IO_KEY: env.TWITTER_API_IO_KEY };
  t.after(() => { Object.assign(env, saved); });
  assert.equal("BLIPBIRD_API_KEY" in clientEnv, false);
  const calls: string[] = [];
  t.mock.method(axios, "get", async (url: string, config: { headers: Record<string, string>; maxRedirects: number; params: { cursor?: string } }) => {
    calls.push(url);
    assert.equal(config.maxRedirects, 0);
    assert.equal(config.headers["X-API-Key"], calls.length === 1 ? "new" : "old");
    return { data: { tweets: [{ id: "1", text: "reply" }], next_cursor: config.params.cursor || "next" } };
  });
  env.BLIPBIRD_API_KEY = "new";
  env.TWITTER_API_IO_KEY = undefined;
  assert.equal(hasTwitterRepliesKey(), true);
  const result = await getTwitterReplies("123", { cursor: "opaque+" });
  assert.equal(result.replies[0].text, "reply");
  assert.equal(result.hasMore, false);
  env.BLIPBIRD_API_KEY = " ";
  env.TWITTER_API_IO_KEY = "old";
  assert.equal((await getTwitterReplies("123")).nextCursor, "next");
  env.TWITTER_API_IO_KEY = undefined;
  assert.equal(hasTwitterRepliesKey(), false);
  await assert.rejects(getTwitterReplies("123"), /required/);
  assert.deepEqual(calls, [
    "https://api.blipbird.com/twitter/tweet/replies",
    "https://api.twitterapi.io/twitter/tweet/replies",
  ]);
});

test("a provider failure is not an empty thread", async (t) => {
  const saved = env.BLIPBIRD_API_KEY;
  t.after(() => { env.BLIPBIRD_API_KEY = saved; });
  env.BLIPBIRD_API_KEY = "new";
  t.mock.method(axios, "get", async () => ({ data: { status: "error", tweets: [] } }));
  await assert.rejects(getTwitterReplies("123"), /Invalid X replies/);
});
