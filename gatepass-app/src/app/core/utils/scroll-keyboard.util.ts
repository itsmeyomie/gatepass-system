/** Keyboard + wheel helpers for desktop-friendly scrolling. */

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export function scrollRegionByKey(event: KeyboardEvent, element: HTMLElement): boolean {
  if (isEditableTarget(event.target)) return false;

  switch (event.key) {
    case 'ArrowDown':
      element.scrollBy({ top: 56, behavior: 'smooth' });
      return true;
    case 'ArrowUp':
      element.scrollBy({ top: -56, behavior: 'smooth' });
      return true;
    case 'PageDown':
      element.scrollBy({ top: element.clientHeight * 0.88, behavior: 'smooth' });
      return true;
    case 'PageUp':
      element.scrollBy({ top: -element.clientHeight * 0.88, behavior: 'smooth' });
      return true;
    case 'Home':
      element.scrollTo({ top: 0, behavior: 'smooth' });
      return true;
    case 'End':
      element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
      return true;
    default:
      return false;
  }
}

/** Let nested scroll areas (tables, nav) handle the wheel first. */
export function shouldPassWheelToNestedTarget(event: WheelEvent, root: HTMLElement): boolean {
  let node = event.target as HTMLElement | null;
  while (node && node !== root) {
    if (node.scrollHeight > node.clientHeight + 1) {
      const oy = getComputedStyle(node).overflowY;
      if (oy === 'auto' || oy === 'scroll' || oy === 'overlay') {
        const maxScroll = node.scrollHeight - node.clientHeight;
        if (event.deltaY > 0 && node.scrollTop < maxScroll - 1) return true;
        if (event.deltaY < 0 && node.scrollTop > 0) return true;
      }
    }
    node = node.parentElement;
  }
  return false;
}

export function scrollRegionByWheel(event: WheelEvent, element: HTMLElement): boolean {
  if (shouldPassWheelToNestedTarget(event, element)) return false;
  element.scrollBy({ top: event.deltaY });
  return true;
}
