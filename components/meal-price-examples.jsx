import Image from 'next/image';

const examples = [
  { image: 'idli-sambar.jpg', name: 'Idli & sambar', elsewhere: 100, menuPrice: 90 },
  { image: 'lemon-rice.jpg', name: 'Lemon rice & chana', elsewhere: 280, menuPrice: 210 },
  { image: 'dal-makhani.jpg', name: 'Dal makhani', elsewhere: 250, menuPrice: 175 },
];

const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function MealPriceExamples() {
  return (
    <section className="food-section" id="prices" aria-labelledby="prices-title">
      <div className="wrap">
        <div className="section-heading">
          <h2 id="prices-title">Good food at the kitchen’s menu price</h2>
          <p>Tap a dish to see how its menu price could compare with a restaurant-app price.</p>
        </div>
        <p className="price-example-note" id="price-example-note">
          Hypothetical prices for comparable portions before fees and taxes. Check the app for current prices and your full total.
        </p>
        <div className="dish-grid">
          {examples.map(({ image, name, elsewhere, menuPrice }) => {
            const savings = Math.round(((elsewhere - menuPrice) / elsewhere) * 100);
            return (
              <details className="price-example" key={image}>
                <summary aria-describedby="price-example-note">
                  <Image src={`/assets/${image}`} alt="" width={504} height={504} unoptimized />
                  <span className="price-example-front">
                    <span className="price-example-name">{name}</span>
                    <span className="price-example-reference">
                      Other app example <strong>{rupees.format(elsewhere)}</strong>
                    </span>
                    <span className="price-example-expand">Show Qavoo example <span aria-hidden="true">+</span></span>
                    <span className="price-example-collapse">Hide Qavoo example <span aria-hidden="true">−</span></span>
                  </span>
                </summary>
                <div className="price-example-result">
                  <div>
                    <span>Qavoo menu price example</span>
                    <strong>{rupees.format(menuPrice)}</strong>
                  </div>
                  <span className="price-example-saving">{`${savings}% less in this example`}</span>
                </div>
              </details>
            );
          })}
        </div>
      </div>
    </section>
  );
}
