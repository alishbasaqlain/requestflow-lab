import { ArrowUpRight, Check, FileText, Undo2 } from "lucide-react";
import { type Item } from "../lib/desk";
type Run = (action: string, index?: number, client?: string) => Promise<void>;

const label = {
  missing: "Missing",
  received: "In review",
  approved: "Approved",
};
export function Checklist({
  items,
  portal,
  busy,
  act,
}: {
  items: Item[];
  portal: boolean;
  busy: boolean;
  act: Run;
}) {
  function item(i: Item, k: number) {
    return (
      <li key={i.name}>
        <div className="row">
          <FileText size={17} />
          <div>
            <strong>{i.name}</strong>
            <small>December 2026</small>
          </div>
        </div>
        <div className="tools">
          {portal && i.status === "missing" ? (
            <button
              className="primary"
              disabled={busy}
              onClick={() => act("submit", k)}
            >
              Submit sample <ArrowUpRight />
            </button>
          ) : !portal && i.status === "received" ? (
            <>
              <button
                className="approve"
                disabled={busy}
                onClick={() => act("approve", k)}
              >
                <Check />
                Approve
              </button>
              <button
                title="Ask for a replacement"
                aria-label={"Return " + i.name}
                disabled={busy}
                onClick={() => act("return", k)}
              >
                <Undo2 />
              </button>
            </>
          ) : (
            <span className={"pill " + i.status}>
              {i.status === "approved" && <Check />}
              {label[i.status]}
            </span>
          )}
        </div>
      </li>
    );
  }
  return <ul>{items.map(item)}</ul>;
}
