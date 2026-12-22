import { businessTypes, taxStatuses } from '../lib/kitchen-application.mjs';

export function Field({ label, name, values, ...inputProps }) {
  return <label className="field">{label}
    <input name={name} defaultValue={values[name] ?? ''} {...inputProps} />
  </label>;
}

export function KitchenFields({ values, correction = false }) {
  // Staff can leave these blank, so a correction must not be blocked by them.
  const optional = key => correction && !values[key];
  return <>
    <Field values={values} name="kitchen" label="Kitchen name" maxLength={100} required />
    <label className="field">{optional('businessType') ? 'Business type (optional)' : 'Business type'}
      <select name="businessType" required={!optional('businessType')} defaultValue={values.businessType ?? ''}>
        <option value="">Choose a business type</option>
        {Object.entries(businessTypes).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </label>
    <Field values={values} name="locality" label="Locality and city" placeholder="Jubilee Hills, Hyderabad" maxLength={120} required />
    <Field values={values} name="cuisine" label="What do you cook?" maxLength={120} required />
    <label className="field">Full kitchen address
      <textarea name="address" rows={3} required maxLength={500} defaultValue={values.address ?? ''} placeholder="Building, street, city and PIN code" />
    </label>
    <Field values={values} name="mapLink" label="Google Maps link (optional)" type="url" maxLength={500} placeholder="https://maps.app.goo.gl/…" />
    {correction && values.latitude != null && <>
      <Field values={values} name="latitude" label="Latitude" type="number" step="any" min={-90} max={90} required />
      <Field values={values} name="longitude" label="Longitude" type="number" step="any" min={-180} max={180} required />
    </>}
    <Field values={values} name="fssai" label="FSSAI number (optional)" inputMode="numeric" pattern="[0-9]{14}" maxLength={14} placeholder="14 digits" />
    <label className="field">{optional('taxStatus') ? 'GST registration (optional)' : 'GST registration'}
      <select name="taxStatus" required={!optional('taxStatus')} defaultValue={values.taxStatus ?? ''}>
        <option value="">Choose your status</option>
        {Object.entries(taxStatuses).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </label>
  </>;
}
