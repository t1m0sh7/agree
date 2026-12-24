const TOP = 24; // отступы от краев окна, снизу еще и меню
const BOTTOM = 130;
const LAST_MS = 1_200; // дольше, чем раскрывается карточка

let frame = 0;

/**
 * Плавно прокручивает страницу к элементу. Место считаем в каждом кадре: карточки вокруг еще двигаются.
 * height нужна, если элемент только раскрывается: это высота, до которой он вырастет.
 */
export function bringIntoView(node: HTMLElement, height = node.offsetHeight) {
  stop();
  const end = performance.now() + LAST_MS;

  function step() {
    const top = node.getBoundingClientRect().top - TOP;
    const hidden = top + TOP + height - (innerHeight - BOTTOM);
    // Не помещается целиком: важнее верх.
    const distance = top < 0 ? top : Math.min(top, Math.max(0, hidden));
    if (Math.abs(distance) >= 1) scrollBy(0, distance * 0.14 + Math.sign(distance));
    if (performance.now() < end) frame = requestAnimationFrame(step);
  }
  frame = requestAnimationFrame(step);
  // Человек прокручивает сам: не мешаем.
  addEventListener("wheel", stop, { once: true, passive: true });
  addEventListener("touchmove", stop, { once: true, passive: true });
}

const stop = () => cancelAnimationFrame(frame);
