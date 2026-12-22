'use client';

import { useState } from 'react';

/** Hovering shows the price through CSS. A tap or the keyboard toggles it. */
export function PriceCard({ children }) {
  const [open, setOpen] = useState(false);
  return (
    <button type="button" className="price-example" aria-expanded={open} aria-describedby="price-example-note"
      onClick={event => { if (event.nativeEvent.pointerType !== 'mouse') setOpen(!open); }} onBlur={() => setOpen(false)}>
      {children}
    </button>
  );
}
