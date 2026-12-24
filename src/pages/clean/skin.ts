document.addEventListener('DOMContentLoaded', () => {
  const link = document.querySelector<HTMLAnchorElement>('header .switch');
  const header = document.querySelector('header');
  const sections = Array.from(document.querySelectorAll('main section[id]'));
  if (!link || !header || !sections.length || !('IntersectionObserver' in window)) return;

  let observer: IntersectionObserver;
  const observeBelowHeader = (height: number) => {
    document.documentElement.style.setProperty('--header-height', height + 'px');
    observer?.disconnect();
    const visible = new Set<Element>();
    const last = sections[sections.length - 1];
    let lastFullyVisible = false;
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
        if (entry.target === last) lastFullyVisible = entry.intersectionRatio >= 1;
      }
      // A short final section may never reach the top of the viewport.
      const current = lastFullyVisible ? last : sections.find(section => visible.has(section));
      if (current) link.hash = current.id;
    }, { rootMargin: `-${height + 1}px 0px 0px`, threshold: [0, 1] });
    sections.forEach(section => observer.observe(section));
  };

  // The sticky header can wrap after a resize or font swap.
  new ResizeObserver(([entry]) => {
    observeBelowHeader(Math.ceil(entry.borderBoxSize[0].blockSize));
  }).observe(header);
});

// /clean opts into view transitions only so the hallway's door can fade it in. Leaving /clean,
// skip the transition: the other pages do not opt in, and Chrome would log the abort.
addEventListener('pageswap', (event) => {
  (event as Event & { viewTransition?: { skipTransition(): void } | null }).viewTransition?.skipTransition();
});
