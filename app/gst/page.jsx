import { BusinessNumber } from '../../components/business-number';
import { Intro } from '../../components/intro';
import { fssaiLicence, gstStates } from '../../lib/gst-numbers.mjs';

export const metadata = { title: 'GST and FSSAI numbers' };

export default function GstPage() {
  return (
    <article className="wrap readable content-block">
      <Intro kicker="Qavoo policies" title="GST and FSSAI numbers"
        lead="Qavoo’s food licence, and our GST number in each state. We’re starting in Hyderabad, Telangana." />
      <h2 className="gst-heading">Food licence (FSSAI)</h2>
      <p className="fssai-number"><BusinessNumber {...fssaiLicence} /></p>
      <p>Every kitchen on Qavoo also has its own FSSAI licence. You can see it on the kitchen’s page in the app.</p>
      <h2 className="gst-heading">GST numbers</h2>
      <table className="gst-table">
        <thead><tr><th scope="col">State or territory</th><th scope="col">GST number</th></tr></thead>
        <tbody>
          {gstStates.map(({ code, name, number, example }) => (
            <tr key={code}>
              <th scope="row">{name}</th>
              <td>
                {number || example ? <BusinessNumber number={number} example={example} />
                  : <span className="gst-soon">Coming soon</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </article>
  );
}
