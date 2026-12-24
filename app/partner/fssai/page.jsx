import Link from 'next/link';
import PartnerTerms from '../../../components/partner-terms';

export const metadata = {
  title: 'FSSAI and kitchen approval',
  description: 'What FSSAI is, how to get it, and what Qavoo checks before approving your kitchen.',
};

const foscos = <a href="https://foscos.fssai.gov.in/" target="_blank" rel="noreferrer">FoSCoS, the official FSSAI website</a>;

// Limits, validity and yearly fee: FSSAI order of 13 March 2026 and FAQ of 27 March 2026.
// Documents and the ₹100 fee: FoSCoS document and business lists.
const sections = [
  ['what', 'What is FSSAI?', [
    'FSSAI is the Food Safety and Standards Authority of India. It’s the government body for food safety.',
    'Anyone who makes food to sell needs an FSSAI registration or licence, including people who cook at home. You get a 14-digit number, which customers can see on your kitchen’s page in Qavoo.',
  ]],
  ['which', 'Which one do you need?', [
    'It depends on how much you sell in a year:',
    ['Up to ₹1.5 crore: FSSAI registration', 'Above ₹1.5 crore, up to ₹50 crore: State licence', 'Above ₹50 crore: Central licence'],
    'Most home kitchens only need the registration. Caterers need a licence.',
  ]],
  ['get', 'How to get it', [
    <ol key="steps">
      <li>Go to {foscos}, and create an account.</li>
      <li>Choose your type of business and enter your yearly sales. The website shows which one you need.</li>
      <li>For a registration, upload your photo and a government photo ID, such as Aadhaar, PAN or Voter ID. Add proof of your kitchen’s address if it’s different from your ID.</li>
      <li>Pay the government fee. A registration costs ₹100 a year.</li>
      <li>FSSAI may approve it straight away or check your kitchen first. Then download your certificate.</li>
    </ol>,
    'A State or Central licence costs more and needs more documents. FoSCoS lists them.',
    'The fee goes to the government, not to Qavoo. If you use an agent, they charge extra.',
  ]],
  ['valid', 'Keep it valid', [
    'FSSAI registrations and licences no longer expire, but you have to pay the fee every year. If you don’t, yours is suspended and you can’t sell food until you’ve paid.',
  ]],
  ['need', 'What Qavoo needs from you', [
    ['Your FSSAI number and certificate', 'A photo ID of the owner', 'A photo of the owner', 'A photo of your kitchen', 'Your kitchen’s pickup address'],
    'You can sign up before you have your FSSAI, but we can’t approve your kitchen without it. If you need help, tick “I’d like Qavoo’s help with FSSAI” when you sign up.',
  ]],
  ['approval', 'How we approve your kitchen', [
    <ol key="approval">
      <li>You sign up in the Qavoo Partner app.</li>
      <li>We call you and check your mobile number, address, FSSAI and tax details.</li>
      <li>If something is missing, the app tells you what to send.</li>
      <li>We approve your kitchen, or tell you why we can’t.</li>
      <li>After approval, add your menu, at least 3 photos of your kitchen, opening hours and payout account. Then turn on orders.</li>
    </ol>,
    'Log in to the app at any time to see your status.',
  ]],
];

export default function FssaiPage() {
  return <PartnerTerms eyebrow="Kitchen partners" title="FSSAI and kitchen approval"
    lead="What FSSAI is, how to get it, and what we check before you can sell."
    terms={sections} highlighted={['need']}>
    <p className="kp-small">FSSAI can change its rules and fees. Check {foscos}, before you apply.</p>
    <p><Link className="button" href="/partner">See how to sign up</Link></p>
  </PartnerTerms>;
}
