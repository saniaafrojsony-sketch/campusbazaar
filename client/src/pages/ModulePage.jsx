import { Link, useOutletContext, useParams } from "react-router-dom";

export default function ModulePage() {
  const { moduleId } = useParams();
  const { modules, apiState } = useOutletContext();
  const module = modules.find((item) => item.id === moduleId);

  if (!module) {
    return (
      <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-8">
        <p className="text-sm text-slate-400">Module not found.</p>
        <Link
          to="/portal"
          className="mt-4 inline-flex rounded-full bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-950"
        >
          Back to portal
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        to="/portal"
        className="inline-flex items-center gap-2 text-sm text-slate-500 transition hover:text-slate-300"
      >
        ← Back to overview
      </Link>

      <section
        className={`rounded-3xl border border-white/10 bg-linear-to-br ${module.accent} p-6 sm:p-8`}
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-2xl">
            <div className="flex items-center gap-3">
              <span className="text-4xl">{module.icon}</span>
              <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1 text-[10px] uppercase tracking-wider text-slate-300">
                {module.badge}
              </span>
            </div>
            <h2 className="mt-5 text-3xl font-semibold tracking-tight text-white">
              {module.name}
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-300">{module.description}</p>
          </div>

          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-white/10 bg-black/20 px-3 py-2 text-xs text-slate-400">
            <span
              className={`h-2 w-2 rounded-full ${
                apiState === "online" ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            {apiState === "online" ? "Connected to API" : "Preview mode"}
          </span>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-slate-500">
            What will live here
          </p>
          <ul className="mt-5 space-y-3">
            {module.next.map((item, index) => (
              <li
                key={item}
                className="flex items-center gap-3 rounded-xl border border-white/5 bg-black/10 px-4 py-3"
              >
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/[0.05] text-xs font-semibold text-slate-300">
                  {index + 1}
                </span>
                <span className="text-sm text-slate-300">{item}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-slate-500">
            Status
          </p>
          <div className="mt-4 rounded-xl border border-emerald-400/15 bg-emerald-400/[0.06] p-4">
            <p className="text-sm font-medium text-emerald-200">Feature shell ready</p>
            <p className="mt-2 text-xs leading-5 text-slate-400">
              This page is a placeholder. We can replace it with the real module
              UI and API calls when we start building features.
            </p>
          </div>
          <Link
            to="/portal"
            className="mt-5 inline-flex rounded-full border border-white/10 bg-white/[0.03] px-4 py-2 text-sm text-slate-200 transition hover:border-white/20"
          >
            Back to portal
          </Link>
        </section>
      </div>
    </div>
  );
}
