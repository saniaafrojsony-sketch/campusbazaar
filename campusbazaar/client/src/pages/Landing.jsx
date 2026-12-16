import { Link } from "react-router-dom";

const trades = [
  {
    icon: "🍛",
    title: "Home-cooked food",
    text: "Daily menus, allergen warnings, cutoffs and pickup windows.",
  },
  {
    icon: "📚",
    title: "Books & items",
    text: "Course-linked listings, condition-based pricing and wishlists.",
  },
  {
    icon: "🔁",
    title: "Swaps & rentals",
    text: "Two-way and three-way swap chains, plus rental tracking.",
  },
  {
    icon: "🎪",
    title: "Club fairs",
    text: "Stall booking, online pre-orders and live sales.",
  },
];

const steps = [
  "Create a verified student profile.",
  "Browse food, books, swaps and club fair stalls.",
  "Order, reserve or swap with a clear handover trail.",
];

export default function Landing() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-[#070b14] text-slate-100">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_top_left,rgba(16,185,129,0.18),transparent_35%),radial-gradient(circle_at_top_right,rgba(56,189,248,0.12),transparent_35%)]" />

      <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-6 py-6">
        <Link to="/" className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-linear-to-br from-emerald-400 to-cyan-500 text-sm font-black text-slate-950">
            CB
          </span>
          <span className="text-sm font-semibold tracking-wide">CampusBazaar</span>
        </Link>

        <nav className="hidden items-center gap-8 text-sm text-slate-400 sm:flex">
          <a className="transition hover:text-white" href="#modules">
            Modules
          </a>
          <a className="transition hover:text-white" href="#how-it-works">
            How it works
          </a>
        </nav>

        <Link
          to="/portal"
          className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-4 py-2 text-sm font-medium text-emerald-200 transition hover:border-emerald-300/50 hover:bg-emerald-400/15"
        >
          Open portal
        </Link>
      </header>

      <main className="relative z-10 mx-auto max-w-7xl px-6 pb-20 pt-14 sm:pt-24">
        <section className="max-w-3xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Verified student marketplace
          </span>

          <h1 className="mt-6 text-5xl font-semibold tracking-tight text-white sm:text-7xl">
            Buy, sell and swap{" "}
            <span className="bg-linear-to-r from-emerald-300 via-cyan-300 to-sky-300 bg-clip-text text-transparent">
              on campus.
            </span>
          </h1>

          <p className="mt-6 max-w-2xl text-base leading-7 text-slate-400 sm:text-lg">
            One place for food pre-orders, second-hand books, peer-to-peer swaps
            and club fair stalls — built around verified students and a clear
            handover trail.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/portal"
              className="rounded-full bg-emerald-400 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300"
            >
              Enter the portal
            </Link>
            <a
              href="#modules"
              className="rounded-full border border-white/10 bg-white/[0.03] px-5 py-3 text-sm font-medium text-slate-200 transition hover:border-white/20 hover:bg-white/[0.06]"
            >
              Explore modules
            </a>
          </div>
        </section>

        <section id="modules" className="mt-20 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {trades.map((trade) => (
            <article
              key={trade.title}
              className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 transition hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/[0.05]"
            >
              <span className="text-2xl">{trade.icon}</span>
              <h2 className="mt-4 text-base font-semibold text-white">{trade.title}</h2>
              <p className="mt-2 text-sm leading-6 text-slate-400">{trade.text}</p>
            </article>
          ))}
        </section>

        <section
          id="how-it-works"
          className="mt-20 grid gap-8 rounded-3xl border border-white/10 bg-white/[0.03] p-6 sm:p-8 lg:grid-cols-[1fr_1.2fr] lg:p-10"
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-emerald-300">
              How it works
            </p>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight text-white">
              Start with the shell. Add features as you go.
            </h2>
            <p className="mt-4 text-sm leading-6 text-slate-400">
              This starter gives you the public site and portal layout. Each
              module page is a placeholder that will become a working feature.
            </p>
          </div>

          <ol className="space-y-4">
            {steps.map((step, index) => (
              <li key={step} className="flex gap-4 rounded-2xl border border-white/5 bg-black/10 p-4">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-400/10 text-sm font-semibold text-emerald-300">
                  {index + 1}
                </span>
                <p className="pt-1 text-sm leading-6 text-slate-300">{step}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/5 px-6 py-6">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>CampusBazaar · CSE471 Group 08</p>
          <p>React · Express · PostgreSQL planned</p>
        </div>
      </footer>
    </div>
  );
}
