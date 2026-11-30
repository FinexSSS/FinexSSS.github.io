// Every claim here comes from the project's own README or measured results.

export type Project = {
  slug: string;
  name: string;
  /** Optional name in Bangla script, shown next to the English name. */
  nameBn?: string;
  tagline: string;
  year: string;
  kind: "Language tech" | "Systems" | "Full stack" | "Mobile" | "Creative" | "Education";
  stack: string[];
  metric?: { value: string; label: string };
  links: { label: string; href: string }[];
  problem: string;
  built: string[];
  decisions: string[];
  featured: boolean;
};

const gh = (repo: string) => `https://github.com/FinexSSS/${repo}`;

export const projects: Project[] = [
  {
    slug: "uddhar",
    name: "uddhar",
    nameBn: "উদ্ধার",
    tagline: "Rescues photos and videos from failing SD cards and USB drives. Rust, for Windows.",
    year: "2026",
    kind: "Systems",
    stack: ["Rust", "Win32 overlapped I/O", "ddrescue algorithm", "File carving", "egui", "GitHub Actions"],
    metric: {
      value: "1 m 43 s",
      label: "to rescue 99% of the data from a simulated failing card; a copy that retries every bad sector takes 3 hours",
    },
    links: [{ label: "Source", href: gh("uddhar") }],
    problem:
      "When a camera card starts failing, a normal copy stops at the first unreadable sector, and tools that retry every bad sector spend hours inside the damaged area while the card gets worse.",
    built: [
      "Imaging that reads the good areas first and comes back for the bad ones, following GNU ddrescue's algorithm, with a ddrescue-compatible map so a rescue can be stopped and resumed.",
      "A carver that finds JPEG, PNG, GIF, MP4/MOV/HEIC and AVI/WAV/WebP files in the image by walking each format's structure, and reports which files include unreadable sectors.",
      "A desktop app (egui) that lists cards, checks the destination, draws a live block map of the rescue and opens the recovered files; CI runs it on a simulated card and screenshots it.",
      "A simulated failing card (bad, weak and hanging sectors, with every read counted) that the tests and the benchmark run against.",
    ],
    decisions: [
      "Every read has a deadline: a hanging read is cancelled with CancelIoEx, and one the driver will not cancel ends the run with the map saved, its buffer deliberately leaked.",
      "No sector is read more than twice before the optional retry pass, half the reads on bad sectors of a copy that retries each one three times.",
      "The card is opened read-only, the image may not go onto the card itself, and the map is written atomically every 5 seconds.",
    ],
    featured: true,
  },
  {
    slug: "khichuri",
    name: "khichuri",
    nameBn: "খিচুড়ি",
    tagline: "A Python toolkit for social-media text that mixes Bangla, Banglish and English.",
    year: "2026",
    kind: "Language tech",
    stack: ["Python", "Naive Bayes", "Hidden Markov model", "Pyodide / WebAssembly", "GitHub Actions"],
    metric: {
      value: "96.8%",
      label: "language-ID accuracy on the ICON test set; a BiLSTM trained on that data scores 94.2%",
    },
    links: [
      { label: "Live demo", href: "https://finexsss.github.io/khichuri/" },
      { label: "Source", href: gh("khichuri") },
    ],
    problem:
      "A single Bangla comment often holds Bangla script (আমি), romanized Bangla (ami) and English (office) at once. NLP pipelines built for one language break on this mix, and there was research code for parts of the problem but no maintained package.",
    built: [
      "Word-level language identification (Bangla, Banglish, English) with a confidence score, using a character n-gram model smoothed by a two-state HMM over sentence context.",
      "Noisy-channel Banglish → Bangla transliteration over a 127k-word vocabulary: 64.9% word accuracy on Google's Dakshina benchmark, against 12.7% for Avro Phonetic.",
      "Matching by sound across scripts with Dhwanilipi, the sound alphabet from my thesis Ekotan: it finds the Bangla original of a Banglish word among 1,000 candidates 84.7% of the time, against 71.5% for transliterating first.",
      "A Bangla Unicode normalizer for the encoding mess in real text, and a command line that processes whole CSV/JSONL datasets.",
      "A demo that runs the real Python package in the browser through WebAssembly, so text never leaves the page.",
    ],
    decisions: [
      "Generated the training data instead of labelling it: a romanizer turns frequent Bangla words into the spellings people actually type (করছি → korchi, তুমি → 2mi).",
      "Tuned only on development splits and reported the test sets once; benchmark data with no license is downloaded at run time and never redistributed.",
      "Zero runtime dependencies and 2 MB of models, which is what made the in-browser demo possible.",
    ],
    featured: true,
  },
  {
    slug: "jukto",
    name: "jukto",
    nameBn: "যুক্ত",
    tagline: "Checks which Bangla conjuncts a font renders, and compares the Bangla fonts people use.",
    year: "2026",
    kind: "Language tech",
    stack: ["TypeScript", "HarfBuzz (WebAssembly)", "React", "Vite", "Vitest"],
    metric: { value: "14", label: "Bangla fonts compared on the 335 conjuncts that occur in real text" },
    links: [
      { label: "Live site", href: "https://finexsss.github.io/jukto/" },
      { label: "Source", href: gh("jukto") },
    ],
    problem:
      "A Bangla font can have every letter and still break conjuncts: the hasanta stays visible, or the letters sit side by side so ন্হ reads like নহ. Checking a font by eye means typing hundreds of conjuncts, and I found no tool that does it.",
    built: [
      "A checker that shapes each conjunct with HarfBuzz, the engine used by Chrome, Firefox and Android, and runs unchanged in Node and the browser.",
      "A web app: drop a font to check it locally, with every conjunct drawn in that font and failures highlighted.",
      "A leaderboard of every Google Fonts family with Bangla support plus Kalpurush, Siyam Rupali and Windows' Nirmala UI.",
    ],
    decisions: [
      "Conjuncts come from real usage: every consonant cluster in wordfreq's 300,000 most frequent Bangla words, weighted by frequency.",
      "Each detection rule came from inspecting real fonts: Hind Siliguri hides the hasanta inside dead-consonant glyphs (caught by comparing outlines), Baloo Da 2 falls back to half forms, Kalpurush draws ত্স as ৎস (correct).",
      "Half forms are reported but not judged, because whether they read well depends on the font's design.",
    ],
    featured: true,
  },
  {
    slug: "hypercopy",
    name: "HyperCopy",
    tagline: "A fast file copier for Windows, written in Rust, built into Explorer's right-click menu.",
    year: "2026",
    kind: "Systems",
    stack: ["Rust", "Win32 / IOCP", "Tauri", "TypeScript", "ratatui"],
    metric: {
      value: "3.4×",
      label: "faster than Windows Explorer copying 160,998 files (23.96 GB): 106 s vs 362 s",
    },
    links: [{ label: "Source", href: gh("HyperCopy") }],
    problem:
      "Explorer treats every file the same way, which is slow both for folders of thousands of small files and for very large ones.",
    built: [
      "“Paste with HyperCopy” in Explorer's context menu, next to the normal Paste.",
      "A progress window with a live speed graph, pause, resume and cancel (Tauri).",
      "A command-line version with a terminal dashboard (ratatui).",
    ],
    decisions: [
      "Picks an I/O strategy per file: parallel batches with reused buffers under 64 KB, 1 MB buffered streaming up to 100 MB, and unbuffered overlapped I/O with an I/O completion port above that.",
      "Large files on fixed drives use up to 16 concurrent 4 MB sector-aligned reads and writes into a pre-allocated destination, falling back to the buffered path if that fails.",
      "Network destinations always use buffered I/O.",
    ],
    featured: true,
  },
  {
    slug: "banglaguard",
    name: "BanglaGuard labelling platform",
    tagline: "The data-labelling site for my CSE400 thesis on bi-script Bangla comments.",
    year: "2026",
    kind: "Full stack",
    stack: ["Next.js", "React", "Neon Postgres", "Vercel"],
    metric: { value: "107,417", label: "bi-script Bangla comments loaded for three annotators" },
    links: [],
    problem:
      "A thesis dataset of more than a hundred thousand comments needed several people to label it consistently, track their progress and hand in results every week, and those people were not developers.",
    built: [
      "A multi-annotator labelling site with per-person quotas, progress tracking and CSV export.",
      "One-click Windows scripts to set up the database and load every comment, run the site, and export the week's labels.",
    ],
    decisions: [
      "Wrote the setup guide for someone who has never deployed anything; the only manual step is creating the Neon database.",
      "The repository is private because it holds thesis data.",
    ],
    featured: true,
  },
  {
    slug: "advising-system",
    name: "University Advising System",
    tagline: "Course advising from application to grades, built solo in PHP and MySQL for CSE370.",
    year: "2025",
    kind: "Full stack",
    stack: ["PHP", "MySQL / MariaDB", "HTML", "CSS"],
    metric: { value: "4 roles", label: "applicant, student, faculty and admin, each with its own workflow" },
    links: [{ label: "Source", href: gh("CSE370-Advising-System") }],
    problem:
      "Course advising involves applications, admissions, seat limits, prerequisites and timetables, with different people allowed to do different things.",
    built: [
      "Online applications with document upload, admin review (admit, wait-list or reject), and faculty management.",
      "A student advising panel to add and drop sections, a course catalogue, and a weekly class schedule.",
      "Faculty tools to approve advising, add or drop sections for any student, and enter grades.",
    ],
    decisions: [
      "A seat is taken in the same SQL statement that checks it is free, so two students cannot both get the last seat.",
      "Adding a section also checks prerequisites (completed or passed here), time clashes and duplicate enrolment; graded courses cannot be dropped.",
    ],
    featured: true,
  },
  {
    slug: "startsmart",
    name: "StartSmart",
    tagline: "A startup feasibility and resource-planning platform with 20 modules.",
    year: "2026",
    kind: "Full stack",
    stack: ["React", "TypeScript", "Supabase", "Tailwind CSS", "shadcn/ui", "Recharts", "React Three Fiber"],
    metric: { value: "20", label: "planning modules, from budget input to business-plan export" },
    links: [{ label: "Source", href: gh("StartSmart") }],
    problem:
      "People with a business idea need to check whether it can work before spending money: costs, break-even, risks and funding.",
    built: [
      "Modules including a feasibility calculator, expense engine, break-even analysis, risk assessment, SWOT analysis, marketing budget, funding sources and a roadmap.",
      "Charts with Recharts and 3D touches with React Three Fiber, on a Supabase backend.",
    ],
    decisions: [
      "Documented the frontend and the backend plan (schemas, migration order, priorities) alongside the code.",
    ],
    featured: true,
  },
  {
    slug: "roadledger",
    name: "RoadLedger",
    tagline: "An offline-first Flutter app for a small rent-a-car business's daily accounts.",
    year: "2025",
    kind: "Mobile",
    stack: ["Flutter", "Dart", "Hive", "Material 3", "GitHub Actions"],
    metric: { value: "0", label: "servers: all data stays on the phone, with backup and restore as text" },
    links: [
      { label: "Live demo", href: "https://finexsss.github.io/Rent-a-car-tracking/" },
      { label: "Source", href: gh("Rent-a-car-tracking") },
    ],
    problem:
      "A small rent-a-car business needed to see each car's daily earnings, expenses and maintenance, and the real profit per day and per month, without paying for a server.",
    built: [
      "Daily entries per car with routes and itemised earnings and expenses; any past month can be opened.",
      "Monthly summaries with net profit after trip expenses and month-end maintenance, and a business overview of all cars that exports the month as CSV.",
      "Backup and restore of the whole ledger as text, archived cars that can be restored, and money shown in the business's currency (৳ by default).",
    ],
    decisions: [
      "Money is stored as integer minor units (paisa) to avoid floating-point rounding errors.",
      "Local storage with Hive, so there is no server or database to set up or pay for.",
      "A widget test drives the whole flow on a 360 px phone screen in CI, so layout overflows fail the build; pushes deploy a web build and an APK.",
    ],
    featured: true,
  },
  {
    slug: "nishipoddo",
    name: "Nishipoddo",
    nameBn: "নিশিপদ্ম",
    tagline: "An interactive Bangla poem in thirteen animated scenes with music-reactive visuals.",
    year: "2026",
    kind: "Creative",
    stack: ["React", "TypeScript", "TanStack Start", "Canvas", "Web Audio API"],
    links: [{ label: "Source", href: gh("theuntoldname") }],
    problem: "A poem about one night, made to be explored page by page rather than read in one go.",
    built: [
      "Thirteen scenes, each opening with a transition taken from its own image: a ripple, ink, stars, the moon, falling petals.",
      "Words in the poem that make the page respond, a small find-the-real-lotus game, and hidden discoveries.",
      "The Web Audio API splits the music into bass, mid and high bands that drive the visuals.",
    ],
    decisions: ["No tooltips: interactions are discovered, to keep the mood of the poem."],
    featured: true,
  },
  {
    slug: "compiler-lab-guide",
    name: "CSE420 Compiler Lab Guide",
    tagline: "An interactive study guide that explains a Flex/Bison compiler lab line by line.",
    year: "2026",
    kind: "Education",
    stack: ["React", "Vite", "Framer Motion"],
    links: [
      { label: "Live site", href: "https://finexsss.github.io/CSE420-Lab-Summer26-BRACU-/" },
      { label: "Source", href: gh("CSE420-Lab-Summer26-BRACU-") },
    ],
    problem: "Compiler lab code is dense, and how an LALR(1) parser actually works is hard to see on paper.",
    built: [
      "Every line of the Flex and Bison files is clickable, with a plain-English explanation.",
      "A step-by-step LALR(1) shift/reduce animation and a syntax-tree explorer.",
      "30+ viva flashcards; on phones, explanation panels become swipe-up drawers.",
    ],
    decisions: ["Built for classmates in BRAC University's Summer 2026 CSE420 lab."],
    featured: false,
  },
  {
    slug: "yggdrasil",
    name: "Personal Yggdrasil",
    tagline: "Personal social-activity data shown as a growing 3D tree you can explore.",
    year: "2025",
    kind: "Creative",
    stack: ["SvelteKit", "Three.js (Threlte)", "Supabase", "Tailwind CSS"],
    links: [
      { label: "Source", href: gh("yggdrasil-16-social-activity-monitor") },
    ],
    problem: "Activity data is usually shown as charts; this asks what it looks like as something that grows.",
    built: ["A metaphorical 3D garden in Three.js through Threlte, backed by Supabase."],
    decisions: [],
    featured: false,
  },
  {
    slug: "shared-traditions",
    name: "Shared Traditions in Bangladesh",
    tagline: "A journal-style research website on shared festivals, Baul songs and belonging.",
    year: "2026",
    kind: "Creative",
    stack: ["React", "TypeScript", "TanStack Start", "shadcn/ui"],
    links: [{ label: "Source", href: gh("cst308project") }],
    problem:
      "A CST308 research project asking what lets people of different religions share the same cultural life, and where that sharing has limits.",
    built: ["Four essays presented as an academic publication website."],
    decisions: [],
    featured: false,
  },
];

/** A real screenshot of the project, or a real excerpt of its output or code. */
export type Media =
  | { kind: "image"; src: string; width: number; height: number; alt: string; caption: string }
  | { kind: "text"; caption: string; text: string };

export const media: Record<string, Media> = {
  uddhar: {
    kind: "image",
    src: "/work/uddhar.webp",
    width: 985,
    height: 705,
    alt: "uddhar's window during a rescue: a grid of squares, mostly green, some amber and red, with rescued and unreadable totals below",
    caption: "The desktop app halfway through a simulated rescue. Screenshot taken by CI on a Windows runner.",
  },
  khichuri: {
    kind: "image",
    src: "/work/khichuri.webp",
    width: 1280,
    height: 930,
    alt: "khichuri's demo page converting the Banglish sentence 'ami tomake valobashi, kmn acho?' into Bangla script, word by word",
    caption: "The live demo, running the Python package in the browser.",
  },
  jukto: {
    kind: "image",
    src: "/work/jukto.webp",
    width: 1280,
    height: 860,
    alt: "jukto's page: a drop zone for a font file and a table ranking Bangla fonts by how many conjuncts they render",
    caption: "The live site and its font leaderboard.",
  },
  hypercopy: {
    kind: "text",
    caption: "From the README: copying 160,998 files (23.96 GB), measured June 2026.",
    text: `tool                        time
Windows Explorer            362 s
HyperCopy                   106 s
HyperCopy, overwrite mode   300 s`,
  },
  "advising-system": {
    kind: "text",
    caption: "From add.php (line breaks added): a seat is checked and taken in one statement.",
    text: `// Take a seat only if one is left, in the same
// statement, so two students cannot both get the
// last seat.
$stmt = $conn->prepare(
    "UPDATE section SET seat = seat - 1
     WHERE section_id = ? AND seat > 0");
$stmt->bind_param("i", $section_id);
$stmt->execute();
if ($stmt->affected_rows === 0) {
    $conn->rollback();
    return "No seats available for this section.";
}`,
  },
  roadledger: {
    kind: "image",
    src: "/work/roadledger.webp",
    width: 824,
    height: 1420,
    alt: "RoadLedger on a phone: a day's entry from Uttara to Gazipur with 5,000 taka earned, 1,200 spent on gas and a net of 3,800",
    caption: "A day's entry in the web build. Every number is stored in paisa.",
  },
  "compiler-lab-guide": {
    kind: "image",
    src: "/work/compiler-lab-guide.webp",
    width: 1280,
    height: 800,
    alt: "The CSE420 lab guide: a sidebar of lessons and an explanation of what a compiler and a lexer are",
    caption: "The live guide.",
  },
};

export const featured = projects.filter((p) => p.featured);
export const more = projects.filter((p) => !p.featured);
export const bySlug = (slug: string) => projects.find((p) => p.slug === slug);

/** Two-digit position of a project in the full list, used as its number everywhere. */
export const numberOf = (p: Project) => String(projects.indexOf(p) + 1).padStart(2, "0");
