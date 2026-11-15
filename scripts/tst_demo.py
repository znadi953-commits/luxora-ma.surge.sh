#!/usr/bin/env python3
"""Application miniature REELLE de Token Superposition Training (TST).

Ce que fait ce script (numpy, aucun GPU ni gros modele) :
  1. Entraine un minuscule modele next-token (embeddings + softmax, SGD)
     en mode STANDARD : 1 token par position.
  2. Entraine le MEME modele en mode TST : phase superposition (bag size s,
     entree = moyenne des embeddings du bag, cible = le bag suivant en
     multi-hot), puis phase recovery en next-token standard.
  3. Compare : tokens originaux traites par pas, perte finale, temps.

C'est une DEMONSTRATION a l'echelle d'un jouet pour appliquer le principe
du papier (coarse-to-fine), pas un pre-entrainement de LLM. Les chiffres
du papier (10B MoE : 4 768 vs 12 311 B200-heures) sont rappeles a la fin
pour l'echelle reelle.
"""
import time
import numpy as np

rng = np.random.default_rng(7)

# --- Petit texte d'entrainement (phrases repetees avec variations) ---
base = """le modele apprend le langage token par token
la recherche dans les documents trouve les passages pertinents
le chat utilise des techniques de recuperation avancees
les experts du melange traitent chaque token utile
la memoire du modele garde le contexte de la phrase
le raisonnement avance etape par etape vers la solution
les donnees diverses ameliorent la comprehension du modele
le calcul parallele accelere entrainement des grands modeles"""
text = (" ".join([base] * 14)).lower()
words = text.split()
vocab = sorted(set(words))
w2i = {w: i for i, w in enumerate(vocab)}
ids = np.array([w2i[w] for w in words])
V = len(vocab)
print(f"corpus: {len(ids)} tokens, vocabulaire: {V} mots")

D, LR, STEPS = 48, 0.6, 260
def softmax(z):
    z = z - z.max(axis=-1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(axis=-1, keepdims=True)

def train_standard(E, W, steps, seq):
    """Next-token classique sur une sequence d'ids."""
    losses = []
    for _ in range(steps):
        x, y = seq[:-1], seq[1:]
        h = E[x]                                   # (L-1, D)
        p = softmax(h @ W)                         # (L-1, V)
        loss = -np.log(p[np.arange(len(y)), y] + 1e-9).mean()
        losses.append(loss)
        g = p; g[np.arange(len(y)), y] -= 1        # gradient softmax
        g /= len(y)
        dW = h.T @ g
        dE = np.zeros_like(E); np.add.at(dE, x, g @ W.T)
        W -= LR * dW; E -= LR * dE
    return losses

def make_bags(seq, s):
    n = (len(seq) // s) * s
    return seq[:n].reshape(-1, s)

def train_tst(E, W, steps, seq, bag=4, ratio=0.35):
    """Phase 1 superposition (coarse), phase 2 recovery (fine)."""
    bags = make_bags(seq, bag)
    losses, sup_steps = [], int(steps * ratio)
    onehot_cache = {}
    for step in range(steps):
        if step < sup_steps:
            x, ybags = bags[:-1], bags[1:]
            h = E[x].mean(axis=1)                  # superposed token (L/s, D)
            p = softmax(h @ W)
            target = np.zeros_like(p)
            for i, yb in enumerate(ybags):
                target[i, yb] = 1.0 / len(yb)      # le bag suivant, pas 1 token
            loss = -(target * np.log(p + 1e-9)).sum(axis=1).mean()
            losses.append(loss)
            g = (p - target) / len(x)
            dW = h.T @ g
            dEb = (g @ W.T) / bag                  # gradient reparti sur le bag
            dE = np.zeros_like(E)
            for i, xb in enumerate(x):
                np.add.at(dE, xb, dEb[i])
            W -= LR * dW; E -= LR * dE
        else:
            losses.append(train_standard(E, W, 1, seq)[-1])
    return losses

for name, fn in [("STANDARD", None), ("TST (bag=4, ratio 0.35)", "tst")]:
    E = rng.normal(0, 0.3, (V, D)); W = rng.normal(0, 0.3, (D, V))
    t0 = time.time()
    losses = train_tst(E, W, STEPS, ids) if fn else train_standard(E, W, STEPS, ids)
    dt = time.time() - t0
    tokens_per_step = len(ids) // 4 if fn else len(ids)
    print(f"\n{name}: perte {losses[0]:.3f} -> {losses[-1]:.3f} | {dt:.2f}s | "
          f"~{tokens_per_step} positions/pas (TST voit 4x plus de texte original par position)")

print("""
Rappel echelle reelle (papier, modele 10B-A1B MoE) :
  baseline 1,05T tokens = 12 311 B200-heures, loss 2,252
  TST      2,0T tokens  =  4 768 B200-heures, loss 2,236  (~39 % du cout, meilleur loss)
  => gain ~2,5x a loss egal. Bag size conseille 4-8, ratio de superposition 0,2-0,4.""")
