// A tax or licence number, clearly marked while it is only an example.
export function BusinessNumber({ number, example }) {
  return number ? <code>{number}</code>
    : <><code>{example}</code> <span className="gst-example">Example</span></>;
}
