import json, urllib.request, http.cookiejar, sys, time, re
base = sys.argv[1]
cj = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
def post(path, payload, timeout=240):
    req = urllib.request.Request(base + path, data=json.dumps(payload).encode(), headers={"Content-Type": "application/json"}, method="POST")
    try:
        with opener.open(req, timeout=timeout) as r: return r.status, r.read().decode("utf-8", "ignore")
    except urllib.error.HTTPError as e: return e.code, e.read().decode("utf-8", "ignore")
# chaque question: (domaine, question, groupes attendus - un groupe = alternatives, il faut en trouver une)
EXAM = [
 ("Forensics", "C'est quoi le DFXML et a quoi ca sert ? Cite document et page.", [["dfxml"],["xml"],["page","p."]]),
 ("Forensics", "Pourquoi les forensic corpora standardises sont importants ? Cite.", [["corpora","corpus"],["reproductib","validation","compar"],["page","p."]]),
 ("Forensics", "Comment automatiser le traitement forensic avec SleuthKit et fiwalk ? Cite.", [["fiwalk"],["xml","dfxml.py"],["page","p."]]),
 ("Forensics", "C'est quoi bulk_extractor et le triage bulk data ? Cite.", [["bulk_extractor"],["feature","triage","email","carte"],["page","p."]]),
 ("Forensics", "Explique le file carving des fichiers fragmentes. Cite.", [["carving"],["fragment"],["page","p."]]),
 ("Forensics", "Quelles techniques anti-forensics et comment les detecter ? Cite.", [["anti-forensic"],["effac","cach","chaff","timestomp","altér","modifi"],["page","p."]]),
 ("IA-fondations", "Comment fonctionne le Transformer et la self-attention ? Cite.", [["attention"],["transformer"],["page","p."]]),
 ("IA-fondations", "Quelle difference entre BERT, GPT-3 et T5 selon NVIDIA ? Cite.", [["bert"],["gpt"],["t5","encoder-decoder","encodeur-décodeur"]]),
 ("IA-fondations", "Combien coute l'entrainement de GPT-3 selon NVIDIA ? Cite.", [["12"],["million","dollars","usd","$"]]),
 ("Techniques", "Explique Chain-of-Thought prompting. Cite.", [["chain-of-thought","chain of thought","cot"],["étape","raisonnement","step"],["page","p."]]),
 ("Techniques", "Comment InstructGPT utilise le feedback humain (RLHF) ? Cite.", [["rlhf","human feedback","feedback humain"],["instruction"]]),
 ("Techniques", "Explique la traduction Bahdanau avec alignement. Cite.", [["align"],["traduction","translation"],["page","p."]]),
 ("Techniques", "Comment classer des phrases avec CNN et detecter la toxicite ? Cite.", [["cnn","convolution"],["classification","classer"],["toxic"]]),
 ("Recherche-PDF", "Comment fonctionne DPR (Dense Passage Retrieval) ? Cite.", [["dense"],["passage"],["vecteur","embedding","vector"]]),
 ("Recherche-PDF", "Difference entre recherche lexicale SPLADE et recherche dense ? Cite.", [["splade","lexical"],["dense"],["page","p."]]),
 ("Recherche-PDF", "C'est quoi HyDE ? Cite.", [["hyde"],["hypoth"]]),
 ("Recherche-PDF", "Quel probleme revele Lost in the Middle ? Cite.", [["milieu","middle"],["long","contexte","context"]]),
 ("Recherche-PDF", "Comment ColPali cherche dans les PDF sans OCR ? Cite.", [["colpali"],["image","vision","visuel"],["page","p."]]),
 ("Agents-RAG", "ReAct vs Tree of Thoughts : difference ? Cite.", [["react"],["tree of thoughts","arbre"]]),
 ("Agents-RAG", "Quelles metriques RAGAS pour evaluer un RAG ? Cite.", [["faithfulness","fidélité"],["relevance","pertinence"]]),
 ("DeepSeek", "Comment DeepSeek-R1 ameliore le raisonnement par RL ? Cite.", [["reinforcement","renforcement","rl"],["raisonnement","reasoning"]]),
 ("DeepSeek", "C'est quoi GRPO dans DeepSeekMath ? Cite.", [["grpo"],["group relative"]]),
 ("DeepSeek", "MoE et MLA chez DeepSeek-V3 : chiffres cles ? Cite.", [["671"],["37"],["moe","experts"],["mla","latent"]]),
 ("DeepSeek", "Resultats TST (Token Superposition) : GPU-heures et loss ? Cite.", [["4 768","4768"],["12 311","12311"],["2,236","2.236","2,252","2.252"]]),
 ("Deploiement", "DeepSeek R1 sur CPU Xeon SGLang : gains TTFT/TPOT INT8 ? Cite.", [["13"],["2,5","2.5"],["ttft"]]),
 ("Deploiement", "Host offloading JAX NVIDIA : resultat sur DeepSeek-V3 ? Cite.", [["908"],["tflops"]]),
 ("Deploiement", "LoRA et QLoRA : principe ? Cite.", [["low-rank","rang faible"],["4-bit","4 bit","quant"]]),
 ("Deploiement", "PagedAttention/vLLM resout quel probleme ? Cite.", [["kv"],["fragment","pagin","bloc","page"]]),
 ("Studio", "Quel est le prix d'un site restaurant chez Zin Studio ?", [["4 900","4900"],["mad","dh"]]),
 ("Studio", "Combien d'agents a le studio et en combien de groupes ?", [["48"],["groupe","group"]]),
 ("Learn", "Dans la bibliotheque Zin Learn, ou trouver des livres gratuits et combien ? Cite.", [["1 633","1633"],["free programming books","ebookfoundation"]]),
 ("Pratique", "Traduis en anglais : 'Le studio livre des sites rapides en sept jours.'", [["studio"],["seven","7"],["website","sites"]]),
]
email = "style" + chr(64) + "example.com"
print("login:", post("/api/auth/login", {"email": email, "password": "StyleTest2026!"})[0], flush=True)
results = []
for i, (dom, q, groups) in enumerate(EXAM, 1):
    status, body = post("/api/router/chat", {"messages": [{"role": "user", "content": q}], "mode": "auto"})
    out = []
    for line in body.splitlines():
        line = line.strip()
        if not line.startswith("data:"): continue
        try: evt = json.loads(line[5:])
        except Exception: continue
        if evt.get("type") == "delta": out.append(evt.get("text", ""))
    ans = "".join(out).lower()
    hits, missed = 0, []
    for g in groups:
        if any(k.lower() in ans for k in g): hits += 1
        else: missed.append(g[0])
    score = hits / len(groups)
    results.append((dom, score, missed, i))
    print(f"[{i:02d}] {dom:14s} {score*100:5.0f}%  {'OK ' if score==1 else 'MISS: '+','.join(missed)}  Q: {q[:60]}", flush=True)
bydom = {}
for dom, s, m, i in results: bydom.setdefault(dom, []).append(s)
print("\n=== SCORES PAR DOMAINE ===")
for dom, ss in bydom.items(): print(f"{dom:14s} {sum(ss)/len(ss)*100:5.0f}%  ({len(ss)} questions)")
tot = sum(s for _, s, _, _ in results) / len(results)
print(f"\nSCORE GLOBAL: {tot*100:.0f}%  ({sum(1 for _,s,_,_ in results if s==1)}/{len(results)} parfaites, {sum(1 for _,s,_,_ in results if s<0.6)} faibles <60%)")
