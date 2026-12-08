import { Link, useOutletContext } from "react-router-dom";

export default function PortalOverview() {
  const { stats, modules, notices, apiState } = useOutletContext();

  return (
    <div className="space-y-8">
      <section className="overflow-hidden rounded-3xl border border-white/10 bg-linear-to-br from-emerald-500/12 via-sky-500/5 to-transparent p-6 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-emerald-300">
              Workspace
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              Your marketplace, one portal.
            </h2>
            <p className="mt-4 text-sm leading-6 text-slate-400">
              This is the shared shell for every CampusBazaar module. The cards
              below are live placeholders — each one will become a working
              feature area as the project grows.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              to="/portal/food"
              className="rounded-full bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300"
            >
              Preview food module
            </Link>
            <Link
              to="/"
              className="rounded-full border border-white/10 bg-white/[0.03] px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:border-white/20"
            >
              View public site
            </Link>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-white/10 bg-white/[0.03] p-5"
          >
            <p className="text-xs uppercase tracking-[0.2em] text-slate-500">{stat.label}</p>
            <p className="mt-3 text-3xl font-semibold tracking-tight text-white">{stat.value}</p>
            <p className="mt-1 text-xs text-slate-500">{stat.hint}</p>
          </div>
        ))}
      </section>

      <section>
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-slate-500">
              Modules
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">
              Feature areas
            </h2>
          </div>
          <span className="hidden text-xs text-slate-500 sm:block">
            {modules.length} module shells
          </span>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {modules.map((module) => (
            <Link
              key={module.id}
              to={module.path}
              className="group relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] p-5 transition hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/[0.05]"
            >
              <div
                className={`pointer-events-none absolute inset-0 bg-linear-to-br ${module.accent} opacity-60 transition group-hover:opacity-100`}
              />
              <div className="relative">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-2xl">{module.icon}</span>
                  <span className="rounded-full border border-white/10 bg-black/20 px-2.5 py-1 text-[10px] uppercase tracking-wider text-slate-400">
                    {module.badge}
                  </span>
                </div>
                <h3 className="mt-5 text-lg font-semibold text-white">{module.name}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-400">{module.description}</p>
                <p className="mt-5 text-xs font-medium text-emerald-300">
                  Open module <span className="transition group-hover:translate-x-0.5">→</span>
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-slate-500">
            What’s next
          </p>
          <ul className="mt-4 space-y-3">
            {notices.map((notice) => (
              <li key={notice} className="flex gap-3 text-sm leading-6 text-slate-400">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                {notice}
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-slate-500">
            Connection
          </p>
          <div className="mt-4 flex items-center gap-3">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                apiState === "online"
                  ? "bg-emerald-400"
                  : apiState === "checking"
                    ? "animate-pulse bg-amber-400"
                    : "bg-rose-400"
              }`}
            />
            <p className="text-sm text-slate-300">
              {apiState === "online"
                ? "Express API is connected."
                : apiState === "checking"
                  ? "Checking the Express API..."
                  : "API offline. Start the server with npm run dev."}
            </p>
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-500">
            The portal reads its modules and stats from <code>/api/portal</code>.
          </p>
        </div>
      </section>
    </div>
  );
}
