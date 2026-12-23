'use client';

// Scrolls to a section on the same page and keeps the address clean.
export function JumpLink({ to, children, ...props }) {
  return <a {...props} href={'#' + to} onClick={(event) => {
    const target = document.getElementById(to);
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }}>{children}</a>;
}
