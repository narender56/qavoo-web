import { effectiveTerms, feeTerms, joiningPurpose, joiningTerms } from '../lib/launch.mjs';

const rupees = value => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2,
}).format(value);
const dish = 200;

export function JoiningFee({ joining }) {
  if (!joining) return 'Ask us';
  return <>
    {joining.before && <><span className="visually-hidden">Normally </span><s>{joining.before}</s> <span className="visually-hidden">, now </span></>}
    <strong className="kp-fee-now">{joining.free ? joining.before ? 'Free now' : 'Free' : joining.now}</strong>
  </>;
}

/** The commission as a headline, for the places where kitchens decide to join. */
export function CommissionHighlight({ launch }) {
  if (launch?.commission === undefined) return null;
  return <p className="commission-highlight">
    <strong>{launch.commission}</strong>
    <span><b>commission, only when you sell</b> Instead of up to 30% commission in other apps</span>
  </p>;
}

export function KitchenPricing({ launch, title, description, children }) {
  const commission = launch?.commissionBasisPoints === undefined ? null : dish * launch.commissionBasisPoints / 10000;
  const tax = commission === null ? 0 : commission * (launch.commissionTaxBasisPoints ?? 0) / 10000;
  return <section className="kp-pricing" id="commission" aria-labelledby="pricing-heading">
    <div className="kp-heading">
      <h2 id="pricing-heading">{title || 'You pay only when you sell'}</h2>
      <p>{description || `${joiningTerms(launch)} Qavoo takes a commission from completed orders.`}</p>
    </div>
    <div className="kp-pricing-grid">
      <dl className="kp-costs">
        <div className="kp-cost-main"><dt>Order commission</dt><dd>{launch?.commission ?? 'See Payments in Qavoo Partner'}</dd>
          {commission !== null && <dd className="kp-cost-keep">{tax > 0 ? `Plus ${launch.commissionTax} GST on the commission. You keep ${rupees(dish - commission - tax)} of a ${rupees(dish)} dish` : `You keep ${100 - launch.commissionBasisPoints / 100}% of your dish price`}</dd>}</div>
        <div><dt>Joining fee</dt><dd><JoiningFee joining={launch?.joining} /></dd>
          <dd className="kp-cost-why">{joiningPurpose}{launch?.joining?.free && launch.joining.before && ' It’s free right now.'}</dd></div>
        <div><dt>Monthly fee</dt><dd>₹0</dd></div>
      </dl>
      <div className="kp-example">
        {commission !== null && <>
          <h3>Example: you sell a dish for {rupees(dish)}</h3>
          <dl>
            <div><dt>Your dish price</dt><dd>{rupees(dish)}</dd></div>
            <div><dt>Qavoo commission ({launch.commission})</dt><dd>−{rupees(commission)}</dd></div>
            {tax > 0 && <div><dt>GST on commission ({launch.commissionTax})</dt><dd>−{rupees(tax)}</dd></div>}
            <div className="kp-total"><dt>You earn</dt><dd>{rupees(dish - commission - tax)}</dd></div>
          </dl>
        </>}
        <p>{feeTerms(launch)}{commission !== null && ' The customer’s GST and the platform fee aren’t part of your earnings. Rounding and refunds can change the final amount.'}</p>
      </div>
    </div>
    {children}
    <p className="kp-small">{effectiveTerms(launch)}</p>
  </section>;
}
