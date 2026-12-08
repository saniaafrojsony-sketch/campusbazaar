import { useEffect, useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import {
  modules as fallbackModules,
  notices as fallbackNotices,
  stats as fallbackStats,
} from "../data/portal.js";

const fallbackPortal = {
  modules: fallbackModules,
  stats: fallbackStats,
  notices: fallbackNotices,
};

export default function PortalLayout() {
  const [data, setData] = useState(fallbackPortal);
  const [apiState, setApiState] = useState("checking");

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/portal", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("API unavailable");
        return response.json();
      })
      .then((payload) => {
        setData(payload);
        setApiState("online");
      })
      .catch((error) => {
        if (error.name !== "AbortError") setApiState("offline");
      });

    return () => controller.abort();
  }, []);

  const navItems = [
    { id: "overview", name: "Overview", icon: "▦", path: "/portal" },
    ...data.modules.map((module) => ({ ...module })),
  ];

  const statusLabel =
    apiState === "online"
      ? "API connected"
      : apiState === "checking"
        ? "Checking API..."
        : "API offline";

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100">
      <div className="mx-auto flex min-h-screen max-w-[1600px]">
        <aside className="hidden w-72 shrink-0 border-r border-white/10 bg-white/[0.015] p-6 lg:flex lg:flex-col">
          <Link to="/" className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-linear-to-br from-emerald-400 to-cyan-500 text-sm font-black text-slate-950">
              CB
            </span>
            <span>
              <span className="block text-sm font-semibold">CampusBazaar</span>
              <span className="block text-xs text-slate-500">Student marketplace</span>
            </span>
          </Link>

          <nav className="mt-10 space-y-1">
            {navItems.map((item) => (
              <NavLink
                key={item.id}
                to={item.path}
                end={item.path === "/portal"}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                    isActive
                      ? "bg-emerald-400/10 text-emerald-200"
                      : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
                  }`
                }
              >
                <span className="w-5 text-center text-base">{item.icon}</span>
                <span>{item.name}</span>
              </NavLink>
            ))}
          </nav>

          <div className="mt-auto space-y-4 pt-8">
            <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span
                  className={`h-2 w-2 rounded-full ${
                    apiState === "online"
                      ? "bg-emerald-400"
                      : apiState === "checking"
                        ? "animate-pulse bg-amber-400"
                        : "bg-rose-400"
                  }`}
                />
                {statusLabel}
              </div>
              <p className="mt-2 text-xs leading-5 text-slate-500">
                Portal data is served by the Express API.
              </p>
            </div>

            <Link
              to="/"
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-slate-500 transition hover:bg-white/[0.04] hover:text-slate-300"
            >
              ← Back to public site
            </Link>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 border-b border-white/10 bg-[#070b14]/85 backdrop-blur-xl">
            <div className="flex items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-10">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-slate-500">
                  CampusBazaar
                </p>
                <h1 className="mt-1 text-lg font-semibold">Portal</h1>
              </div>

              <div className="flex items-center gap-3">
                <div className="hidden rounded-full border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-slate-400 sm:block">
                  Demo student
                </div>
                <div className="grid h-9 w-9 place-items-center rounded-full bg-linear-to-br from-emerald-400 to-cyan-500 text-xs font-bold text-slate-950">
                  SS
                </div>
              </div>
            </div>

            <div className="flex gap-2 overflow-x-auto border-t border-white/5 px-4 py-3 lg:hidden">
              {navItems.map((item) => (
                <NavLink
                  key={item.id}
                  to={item.path}
                  end={item.path === "/portal"}
                  className={({ isActive }) =>
                    `whitespace-nowrap rounded-full px-3 py-1.5 text-xs transition ${
                      isActive
                        ? "bg-emerald-400/10 text-emerald-200"
                        : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
                    }`
                  }
                >
                  {item.icon} {item.name}
                </NavLink>
              ))}
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 lg:p-10">
            <Outlet context={{ ...data, apiState }} />
          </main>
        </div>
      </div>
    </div>
  );
}
