import json, time, asyncio, aiohttp

CAT = json.load(open('/tmp/fl_catalog.json'))

PLATFORMS = {
    'aihorde': dict(url='https://oai.aihorde.net/v1/chat/completions', auth='Bearer 0000000000'),
    'llm7':    dict(url='https://api.llm7.io/v1/chat/completions', auth=None),
    'ovh':     dict(url='https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions', auth=None),
    'kilo':    dict(url='https://api.kilo.ai/api/gateway/v1/chat/completions', auth=None),
}

BODY = {
    "messages": [{"role": "user", "content": "Reply with exactly one word: OK"}],
    "max_tokens": 24,
    "stream": False,
}

async def probe(sem, sess, platform, model):
    cfg = PLATFORMS[platform]
    headers = {"Content-Type": "application/json"}
    if cfg['auth']:
        headers["Authorization"] = cfg['auth']
    body = dict(BODY, model=model)
    t0 = time.time()
    async with sem:
        try:
            async with sess.post(cfg['url'], json=body, headers=headers,
                                 timeout=aiohttp.ClientTimeout(total=100)) as r:
                raw = await r.text()
                dt = round(time.time() - t0, 1)
                if r.status != 200:
                    return dict(platform=platform, model=model, ok=False, status=r.status,
                                secs=dt, note=raw[:200].replace('\n', ' '))
                d = json.loads(raw)
                ch = (d.get('choices') or [{}])[0]
                msg = ch.get('message') or {}
                txt = (msg.get('content') or '').strip()
                if not txt and msg.get('reasoning_content'):
                    txt = '[reasoning only] ' + msg['reasoning_content'].strip()[:60]
                if not txt:
                    return dict(platform=platform, model=model, ok=False, status=200, secs=dt,
                                note='200 but empty content: ' + raw[:160].replace('\n', ' '))
                return dict(platform=platform, model=model, ok=True, status=200, secs=dt,
                            note=txt[:80].replace('\n', ' '))
        except asyncio.TimeoutError:
            return dict(platform=platform, model=model, ok=False, status='timeout',
                        secs=round(time.time() - t0, 1), note='no answer in 100s')
        except Exception as e:
            return dict(platform=platform, model=model, ok=False, status='error',
                        secs=round(time.time() - t0, 1), note=type(e).__name__ + ': ' + str(e)[:140])

async def main():
    jobs = []
    conc = {'aihorde': 3, 'llm7': 3, 'ovh': 2, 'kilo': 3}
    sems = {p: asyncio.Semaphore(c) for p, c in conc.items()}
    async with aiohttp.ClientSession() as sess:
        for p in PLATFORMS:
            for m in [x['modelId'] for x in CAT['models'] if x['platform'] == p]:
                jobs.append(probe(sems[p], sess, p, m))
        res = await asyncio.gather(*jobs)
    json.dump(res, open('/tmp/keyless_probe.json', 'w'), indent=1)
    for p in PLATFORMS:
        rows = [r for r in res if r['platform'] == p]
        ok = [r for r in rows if r['ok']]
        print(f"{p}: {len(ok)}/{len(rows)} answered")
        for r in rows:
            print(('  OK ' if r['ok'] else '  -- '), r['model'][:60], r['status'], r['secs'], '|', r['note'][:90])

asyncio.run(main())
