export function Intro({ kicker, title, lead }) {
  return (
    <>
      <p className="eyebrow">{kicker}</p>
      <h1>{title}</h1>
      <p className="lead">{lead}</p>
    </>
  );
}
