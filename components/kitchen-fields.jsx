export function Field({ label, name, values, ...inputProps }) {
  return <label className="field">{label}
    <input name={name} defaultValue={values[name] ?? ''} {...inputProps} />
  </label>;
}
