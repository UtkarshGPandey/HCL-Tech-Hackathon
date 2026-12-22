import { useCallback, useEffect, useState } from "react";
import { loadOverview, type DataIssue, type Risks } from "./api";
import { DataProblems } from "./DataProblems";
import { day } from "./format";
import { RiskOverview } from "./RiskOverview";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; risks: Risks; issues: DataIssue[] };

export function App() {
  const [state, setState] = useState<State>({ status: "loading" });

  const load = useCallback(() => {
    setState({ status: "loading" });
    loadOverview().then(
      (result) => setState({ status: "ready", ...result }),
      (error: Error) => setState({ status: "error", message: error.message }),
    );
  }, []);

  useEffect(load, [load]);

  return (
    <>
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex h-12 max-w-6xl items-center justify-between px-6">
          <span className="text-lg font-semibold">Supply risk</span>
          {state.status === "ready" && (
            <span className="text-slate">Stock as of {day(state.risks.as_of, "long")}</span>
          )}
        </div>
      </header>

      <main className="mx-auto min-h-screen max-w-6xl px-6 py-6">
        {state.status === "loading" && <p role="status">Loading stock and orders</p>}

        {state.status === "error" && (
          <div role="alert">
            <h1 className="text-2xl font-medium">Results could not be loaded</h1>
            <p className="mt-2 max-w-prose text-slate">{state.message}</p>
            <button
              type="button"
              onClick={load}
              className="mt-4 cursor-pointer rounded bg-petrol px-4 py-2 font-medium text-paper"
            >
              Try again
            </button>
          </div>
        )}

        {state.status === "ready" && (
          <>
            <RiskOverview risks={state.risks} />
            <DataProblems issues={state.issues} />
          </>
        )}
      </main>
    </>
  );
}
