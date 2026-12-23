import { WorkflowStation, workflowStateLabel } from "./tileData";

interface WorkflowLineProps {
  stations: WorkflowStation[];
  onSelect?: (stationId: string) => void;
}

/** The grade pipeline as a connected line of stations with explicit state words. */
export default function WorkflowLine({ stations, onSelect }: WorkflowLineProps) {
  return (
    <nav className="workflow-line" aria-label="Grade workflow stages">
      <ol className="workflow-line__track">
        {stations.map((station, index) => {
          const content = (
            <>
              <span className="workflow-line__dot" aria-hidden="true" />
              <span className="workflow-line__word">{station.label}</span>
              <span className="workflow-line__state">
                {workflowStateLabel(station.state)}
              </span>
            </>
          );
          return (
            <li
              key={station.id}
              className={`workflow-line__station workflow-line__station--${station.state}`}
            >
              {onSelect ? (
                <button
                  type="button"
                  className="workflow-line__button"
                  onClick={() => onSelect(station.id)}
                  aria-current={station.state === "active" || station.state === "attention" ? "step" : undefined}
                >
                  {content}
                </button>
              ) : (
                <span className="workflow-line__static" aria-current={station.state === "active" ? "step" : undefined}>
                  {content}
                </span>
              )}
              {index < stations.length - 1 && (
                <span className="workflow-line__connector" aria-hidden="true" />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
