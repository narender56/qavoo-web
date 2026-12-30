// A tax or licence number, once Qavoo has it.
export function BusinessNumber({ number }) {
  return number ? <code>{number}</code> : <span className="gst-soon">Coming soon</span>;
}
