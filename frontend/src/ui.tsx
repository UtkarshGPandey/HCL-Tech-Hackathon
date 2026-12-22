import type { ReactNode } from "react";
import { Link } from "./router";

export function Loading() {
  return <p role="status">Loading results</p>;
}

export function Problem({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div role="alert">
      <h1 className="text-2xl font-medium">Results could not be loaded</h1>
      <p className="mt-2 max-w-prose text-slate">{message}</p>
      <button
        type="button"
        onClick={retry}
        className="mt-4 cursor-pointer rounded bg-petrol px-4 py-2 font-medium text-paper"
      >
        Try again
      </button>
    </div>
  );
}

/** Leads to the next screen in the demo. */
export function NextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-block rounded bg-petrol px-4 py-2 font-medium text-paper">
      {children}
    </Link>
  );
}

/** One or two sentences that say what the page shows. */
export function Headline({ children, second }: { children: ReactNode; second?: ReactNode }) {
  return (
    <div className="text-[1.75rem] leading-9 font-medium">
      <h1>{children}</h1>
      {second && <p>{second}</p>}
    </div>
  );
}

/** Table header row that marks which columns are recorded (solid) and which are estimates (hatched). */
export function CertaintyRow({ labels, estimates }: { labels: number; estimates: number }) {
  return (
    <tr>
      <td colSpan={labels} />
      <th scope="colgroup" className="px-3 pt-3 text-right font-normal whitespace-nowrap">
        Stock record
        <div className="rule-sure mt-1" />
      </th>
      <th scope="colgroup" colSpan={estimates} className="pt-3 pl-3 text-left font-normal">
        Estimate
        <div className="rule-estimate mt-1" />
      </th>
    </tr>
  );
}

export function Th({ children, right, wide }: { children: ReactNode; right?: boolean; wide?: boolean }) {
  return (
    <th scope="col" className={`py-2 font-medium ${wide ? "" : "whitespace-nowrap"} ${right ? "px-3 text-right" : "pr-3 text-left"}`}>
      {children}
    </th>
  );
}

export function Num({ children, strong }: { children: ReactNode; strong?: boolean }) {
  return <td className={`px-3 py-1 text-right ${strong ? "font-semibold" : ""}`}>{children}</td>;
}
