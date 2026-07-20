/** The recent event ticker, drawn from the server-produced snapshot log. */
export function Log({ log }: { log: readonly string[] }) {
  return (
    <div className="log">
      {log.slice(-8).map((line, i) => (
        <div key={i} className="log-line">
          {line}
        </div>
      ))}
    </div>
  );
}
