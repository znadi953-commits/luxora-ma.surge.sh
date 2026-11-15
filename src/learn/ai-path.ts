/* The 50-step path — the roadmap in the reference, rebuilt on what is true.
 *
 * The reference sheet is a good map and a bad promise: "learn AI in 50 steps" is a picture, not a
 * plan, and half its boxes name a tool that has already changed. What is worth keeping is the
 * ORDER — understand the field, then the maths you actually need, then one model, then one real
 * project, then the thing people pay for — and the fact that every step is small enough to finish
 * in an evening.
 *
 * So every step below has three fields and no more:
 *   what  — one action, doable in one sitting
 *   free  — a real, free resource that teaches that one thing (no paywall, no signup wall)
 *   here  — the page on this site where you do it, when we have one
 *
 * The `here` links matter: a path that ends in "go and read" is a library. This one can end in a
 * working page, a quote, a voice-over or an audit, because those are the tools in this building.
 */

export type Step = {
  n: number;
  stage: string;
  title: string;
  what: string;
  /** a free resource that teaches exactly this — absent when the step is only doable here */
  free?: { label: string; href: string };
  here?: { label: string; href: string };
};

export const STAGES = [
  { id: "ground", label: "Ground", note: "what the field is, in words you can use" },
  { id: "maths", label: "Numbers", note: "only the maths a model actually needs" },
  { id: "first", label: "First model", note: "one model you trained yourself, however small" },
  { id: "deep", label: "Depth", note: "the architectures behind the words people throw around" },
  { id: "build", label: "Build", note: "something real, that runs without you" },
  { id: "work", label: "Work", note: "the part people pay for: judgement, cost, ethics" },
  { id: "keep", label: "Keep going", note: "the habits that outlast the hype cycle" },
] as const;

export const STEPS: Step[] = [
  // ── ground ────────────────────────────────────────────────────────────────
  { n: 1, stage: "ground", title: "Say what AI actually is", what: "Write, in two sentences you would say to a customer, what a model does and what it does not.", free: { label: "Elements of AI", href: "https://www.elementsofai.com/" } },
  { n: 2, stage: "ground", title: "Find three AI uses near you", what: "Name three businesses in your city using AI, and what exactly it does for them.", free: { label: "OurAI-stack notes", href: "https://github.com/wide-trace/open-higgsfield" }, here: { label: "Live watch", href: "/watch" } },
  { n: 3, stage: "ground", title: "Learn the ten words", what: "Model, weights, token, prompt, embedding, inference, training, dataset, overfitting, context.", free: { label: "Google ML glossary", href: "https://developers.google.com/machine-learning/glossary" } },
  { n: 4, stage: "ground", title: "See one model answer", what: "Ask a model the same question twice, worded differently, and note what changed.", free: { label: "Zin chat, open in the browser", href: "https://luxora-studio-blush.vercel.app/chat" }, here: { label: "Chat", href: "/chat" } },
  { n: 5, stage: "ground", title: "Write your first prompt properly", what: "Role, task, format — three lines, no politeness, no preamble.", free: { label: "OpenAI prompting guide", href: "https://platform.openai.com/docs/guides/prompt-engineering" }, here: { label: "Prompt composer", href: "/prompt" } },
  // ── numbers ───────────────────────────────────────────────────────────────
  { n: 6, stage: "maths", title: "Python, just enough", what: "Variables, lists, dicts, loops, functions, and reading a file. Nothing else yet.", free: { label: "Python tutorial", href: "https://docs.python.org/3/tutorial/" } },
  { n: 7, stage: "maths", title: "Numbers in Python", what: "NumPy arrays: shape, slicing, mean, sum. Do it once without a loop.", free: { label: "NumPy quickstart", href: "https://numpy.org/doc/stable/user/quickstart.html" } },
  { n: 8, stage: "maths", title: "Tables in Python", what: "pandas: read a CSV, filter rows, group by a column, sort.", free: { label: "pandas 10 minutes", href: "https://pandas.pydata.org/docs/user_guide/10min.html" } },
  { n: 9, stage: "maths", title: "The statistics that matter", what: "Mean vs median, spread, a correlation that is not causation, and a sample that lies.", free: { label: "StatQuest", href: "https://www.youtube.com/@statquest" } },
  { n: 10, stage: "maths", title: "Linear algebra on one page", what: "Vectors, matrices, dot product and what a matrix multiply does to a picture.", free: { label: "3Blue1Brown — essence of linear algebra", href: "https://www.3blue1brown.com/topics/linear-algebra" } },
  { n: 11, stage: "maths", title: "Derivatives and gradients", what: "What a slope means, why training walks downhill, and what a learning rate does.", free: { label: "Khan Academy calculus", href: "https://www.khanacademy.org/math/calculus-1" } },
  { n: 12, stage: "maths", title: "Plot before you claim", what: "Take any table you have and draw it. Most 'insights' die at this step.", free: { label: "Matplotlib gallery", href: "https://matplotlib.org/stable/gallery/index.html" }, here: { label: "Studio", href: "/studio" } },
  // ── first model ───────────────────────────────────────────────────────────
  { n: 13, stage: "first", title: "Train a tiny model today", what: "scikit-learn: a decision tree on a real CSV, then read the tree it learned.", free: { label: "scikit-learn getting started", href: "https://scikit-learn.org/stable/getting_started.html" } },
  { n: 14, stage: "first", title: "Measure it honestly", what: "Split train and test, print accuracy and a confusion matrix, and say what it misses.", free: { label: "scikit-learn model evaluation", href: "https://scikit-learn.org/stable/modules/model_evaluation.html" } },
  { n: 15, stage: "first", title: "Overfit on purpose", what: "Make a model fit 100% and fail on new data — once seen, never forgotten.", free: { label: "Google — overfitting", href: "https://developers.google.com/machine-learning/crash-course/overfitting/overfitting" } },
  { n: 16, stage: "first", title: "Clean a real dataset", what: "Missing values, duplicates, dates written three ways. The work is here.", free: { label: "pandas — cleaning data", href: "https://pandas.pydata.org/docs/user_guide/missing_data.html" } },
  { n: 17, stage: "first", title: "Regression, then classification", what: "Predict a number, then predict a yes/no. Same loop, different last layer.", free: { label: "Google ML crash course", href: "https://developers.google.com/machine-learning/crash-course" } },
  { n: 18, stage: "first", title: "A neural network you wrote", what: "Follow Karpathy's micrograd, then his 'zero to hero' first video, typing every line.", free: { label: "Karpathy — neural networks zero to hero", href: "https://karpathy.ai/zero-to-hero.html" } },
  // ── depth ─────────────────────────────────────────────────────────────────
  { n: 19, stage: "deep", title: "Know the eight kinds of model", what: "GPT, mixture-of-experts, reasoning, vision-language, small, action, hierarchical, concept — what each is FOR.", free: { label: "Hugging Face course", href: "https://huggingface.co/learn/llm-course" }, here: { label: "Architecture", href: "/stack" } },
  { n: 20, stage: "deep", title: "Attention, in one picture", what: "Queries, keys, values; why a transformer reads a whole sentence at once.", free: { label: "Illustrated Transformer", href: "https://jalammar.github.io/illustrated-transformer/" } },
  { n: 21, stage: "deep", title: "Build a transformer", what: "Karpathy's 'Let's build GPT', on your own laptop, at the smallest size that learns.", free: { label: "nanoGPT", href: "https://github.com/karpathy/nanoGPT" } },
  { n: 22, stage: "deep", title: "Fine-tune something small", what: "Take a small open model and teach it one style or one task you care about.", free: { label: "Hugging Face — fine-tuning", href: "https://huggingface.co/docs/transformers/training" } },
  { n: 23, stage: "deep", title: "Embeddings and a vector search", what: "Turn 500 sentences into vectors, then find the nearest one to a new question.", free: { label: "Hugging Face — embeddings", href: "https://huggingface.co/docs/transformers/main_classes/pipelines" } },
  { n: 24, stage: "deep", title: "Retrieval that helps", what: "Chunk a document, embed it, retrieve three passages, and answer only from them.", free: { label: "Building RAG from scratch", href: "https://github.com/langchain-ai/rag-from-scratch" } },
  { n: 25, stage: "deep", title: "Vision, cheaply", what: "Classify 10 kinds of images with a pretrained model and 30 lines.", free: { label: "PyTorch tutorials", href: "https://pytorch.org/tutorials/" } },
  { n: 26, stage: "deep", title: "Speech in, speech out", what: "Transcribe 30 seconds with Whisper, then speak a sentence back.", free: { label: "OpenAI Whisper", href: "https://github.com/openai/whisper" }, here: { label: "Voice studio", href: "/voice" } },
  { n: 27, stage: "deep", title: "Diffusion, in principle", what: "Noise added, noise removed; why the prompt steers the removal.", free: { label: "Hugging Face diffusion course", href: "https://huggingface.co/learn/diffusion-course" }, here: { label: "Image studio", href: "/studio" } },
  { n: 28, stage: "deep", title: "Reinforcement learning, one grid", what: "An agent in a 5×5 grid that learns a path by being rewarded.", free: { label: "Spinning Up — RL intro", href: "https://spinningup.openai.com/en/latest/spinningup/rl_intro.html" } },
  // ── build ─────────────────────────────────────────────────────────────────
  { n: 29, stage: "build", title: "Ship a page that calls a model", what: "One input, one API call, one output. Nothing else. Then put it on the internet.", free: { label: "Next.js learn", href: "https://nextjs.org/learn" }, here: { label: "Studio", href: "/studio" } },
  { n: 30, stage: "build", title: "A server route, not a secret in the browser", what: "Keys live on the server. Move the call behind one endpoint.", free: { label: "OWASP — secrets", href: "https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html" } },
  { n: 31, stage: "build", title: "Give it one tool", what: "A function the model may call: read a page, run a query, send a message.", free: { label: "OpenAI function calling", href: "https://platform.openai.com/docs/guides/function-calling" } },
  { n: 32, stage: "build", title: "Plan, act, check", what: "Make the agent write the plan first, run one step, and report what actually happened.", free: { label: "Anthropic — building agents", href: "https://www.anthropic.com/engineering/building-effective-agents" }, here: { label: "Agent", href: "/agent" } },
  { n: 33, stage: "build", title: "Memory that is not a chat log", what: "Store facts and procedures separately, with how often each proved right.", free: { label: "LangGraph — memory", href: "https://langchain-ai.github.io/langgraph/concepts/memory/" }, here: { label: "Agent", href: "/agent" } },
  { n: 34, stage: "build", title: "A visual output, not a paragraph", what: "Make the answer a chart, a table or a diagram someone can use.", here: { label: "Diagram", href: "/diagram" }, free: { label: "Mermaid docs", href: "https://mermaid.js.org/intro/" } },
  { n: 35, stage: "build", title: "Test the thing", what: "Five cases: one normal, one empty, one huge, one rude, one in Darija.", free: { label: "Playwright", href: "https://playwright.dev/" } },
  { n: 36, stage: "build", title: "Watch the cost", what: "Log tokens, latency and which engine answered. A cheap model that fails twice is expensive.", here: { label: "Keys & engines", href: "/tools" } },
  { n: 37, stage: "build", title: "Guard the door", what: "Rate limit, a size limit, an authorisation check on every route — including the ones you forgot.", free: { label: "OWASP API top 10", href: "https://owasp.org/API-Security/editions/2023/en/0x11-t10/" }, here: { label: "Security audit", href: "/security" } },
  { n: 38, stage: "build", title: "Deploy it for free, then audit it", what: "Put it on Vercel's free tier and run a real audit against the live URL.", here: { label: "SEO audit", href: "/seo" } },
  // ── work ──────────────────────────────────────────────────────────────────
  { n: 39, stage: "work", title: "Match the tool to the job", what: "Small model for a classification, big one for a plan, none for arithmetic.", free: { label: "Model sizes, Hugging Face", href: "https://huggingface.co/blog/large-language-models" } },
  { n: 40, stage: "work", title: "Measure quality, not vibes", what: "Twenty real questions, a rubric, a score before and after each change.", free: { label: "Hugging Face — evaluation", href: "https://huggingface.co/docs/evaluate/index" } },
  { n: 41, stage: "work", title: "Bias and privacy, in Moroccan terms", what: "Law 09-08, personal data, and what you may not scrape or keep.", free: { label: "CNDP", href: "https://www.cndp.ma/" }, here: { label: "Leads", href: "/leads" } },
  { n: 42, stage: "work", title: "Cost it like a business", what: "Price per request, free-tier ceilings, and the moment it stops being free.", free: { label: "OpenAI pricing", href: "https://openai.com/api/pricing/" }, here: { label: "Free stack", href: "/free" } },
  { n: 43, stage: "work", title: "Write it down for a non-engineer", what: "One page: what it does, what it costs, what it will not do.", free: { label: "Google — technical writing", href: "https://developers.google.com/tech-writing" } },
  { n: 44, stage: "work", title: "Sell one outcome, not a model", what: "A quote for a result ('a site and 30 posts') rather than for tokens.", here: { label: "Prompt composer", href: "/prompt" } },
  { n: 45, stage: "work", title: "Set the limits out loud", what: "Say what the system will refuse, and make it refuse in words a person understands.", free: { label: "Anthropic — responsible use", href: "https://www.anthropic.com/news/anthropics-responsible-scaling-policy" } },
  // ── keep going ────────────────────────────────────────────────────────────
  { n: 46, stage: "keep", title: "Read one paper a week", what: "Abstract, method, the one figure. Skip the rest; you are not being examined.", free: { label: "arXiv cs.CL", href: "https://arxiv.org/list/cs.CL/recent" } },
  { n: 47, stage: "keep", title: "Read the code of one tool you use", what: "Pick a small open-source project and follow one request through it.", free: { label: "GitHub explore", href: "https://github.com/explore" }, here: { label: "Repo radar", href: "/radar" } },
  { n: 48, stage: "keep", title: "Keep a lab notebook", what: "Every experiment: what you changed, what you measured, what surprised you.", here: { label: "Agent runs", href: "/runs" } },
  { n: 49, stage: "keep", title: "Teach it back", what: "Explain one thing you learned to someone who does not code. If they get it, you have it.", here: { label: "Class", href: "/class" } },
  { n: 50, stage: "keep", title: "Pick one problem and stay on it", what: "Depth compounds; breadth is a hobby. Choose the thing you will still care about in a year.", here: { label: "Agent", href: "/agent" } },
];

/** Progress is only ever what the browser remembers — there is no account in this feature. */
export const STORAGE_KEY = "zin.path.v1";

export function nextStep(done: ReadonlySet<number>): Step | null {
  return STEPS.find((step) => !done.has(step.n)) ?? null;
}
