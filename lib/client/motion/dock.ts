// Движение меню внизу. Пункты растут под курсором и раздвигают соседей, светлый круг переезжает
// к открытому разделу, а для действий с выбранными задачами полоса раскрывается в панель.
// Размеры и места считаются из пружин и рисуются в одном кадре.
import { clamp, createSpring, ramp } from "./spring";

const DISC = 44;
const GAP = 10;
const GROW = 0.32;
const NARROW = "(hover: none), (max-width: 767px)";

export type Dock = ReturnType<typeof createDock>;

export function createDock(menu: HTMLElement) {
  const all = (selector: string) => [...menu.querySelectorAll<HTMLElement>(selector)];
  const one = (selector: string) => menu.querySelector<HTMLElement>(selector)!;
  const items = all("[data-item]");
  const icons = all(".ico");
  const discs = all(".disc");
  const tips = all(".menu-tip");
  const [glass, list, circle, deck] = [
    ".menu-glass",
    ".menu-items",
    ".menu-circle",
    ".menu-deck",
  ].map(one);
  const count = items.length;

  const narrow = matchMedia(NARROW); // телефон: подписи видны всегда, увеличения нет
  let slot = DISC + GAP;
  let pad = 5;
  let activeIndex = -1;
  let isBusy = false;
  let leftover: HTMLElement | null = null; // копия панели, которая гаснет после закрытия

  const near = items.map(() => createSpring(0, 15, draw)); // близость курсора, 0..1
  const hover = items.map(() => createSpring(0, 20, draw)); // подпись и подложка
  const head = createSpring(0, 20, draw); // края круга едут с разной скоростью
  const tail = createSpring(0, 20, draw);
  const turn = createSpring(0, 13, draw, () => {
    if (turn.target === 0) leftover?.remove();
  }); // 0 меню, 1 панель
  const deckWidth = createSpring(300, 15, draw);

  function draw() {
    const scale = near.map((spring) => 1 + spring.value * GROW);
    const width = scale.map((value) => (narrow.matches ? slot : DISC * value + GAP));
    const total = width.reduce((sum, value) => sum + value, 0);
    const left = width.map((_, i) =>
      width.slice(0, i).reduce((sum, value) => sum + value, -total / 2),
    );
    const center = (i: number) => left[i] + width[i] / 2;

    const menuWidth = total + pad * 2;
    const full = menuWidth + (deckWidth.value - menuWidth) * turn.value;
    glass.style.width = `${full}px`;
    glass.style.left = `${-full / 2}px`;
    list.style.opacity = String(1 - ramp(turn.value, 0, 0.42));
    list.style.scale = String(1 - 0.1 * ramp(turn.value, 0, 0.6));
    for (const panel of [deck, leftover]) {
      if (!panel) continue;
      panel.style.opacity = String(ramp(turn.value, 0.38, 0.6));
      panel.style.width = `${full}px`;
    }

    items.forEach((item, i) => {
      const shown = clamp(hover[i].value);
      item.style.width = `${width[i]}px`;
      item.style.transform = `translate3d(${left[i]}px, 0, 0)`;
      icons[i].style.transform = narrow.matches ? "" : `scale(${(scale[i] * 22) / 29})`;
      discs[i].style.transform = `scale(${scale[i] * (0.8 + 0.2 * shown)})`;
      discs[i].style.opacity = String(shown);
      tips[i].style.opacity = String(ramp(shown, 0.12, 0.88));
      tips[i].style.transform =
        `translate3d(calc(${center(i)}px - 50%), ${(1 - shown) * 9}px, 0) scale(${0.92 + 0.08 * shown})`;
    });

    // Место круга в долях пункта: между двумя соседями он вытягивается
    const at = (position: number, side: -1 | 1) => {
      const i = clamp(Math.floor(position), 0, count - 1);
      const next = Math.min(count - 1, i + 1);
      const radius = (k: number) => (narrow.matches ? slot : DISC * scale[k]) / 2;
      const edge = (k: number) => center(k) + side * radius(k);
      return edge(i) + (position - i) * (edge(next) - edge(i));
    };
    const start = at(Math.min(head.value, tail.value), -1);
    const end = at(Math.max(head.value, tail.value), 1);
    const height = narrow.matches ? 56 : DISC * scale[clamp(Math.round(head.value), 0, count - 1)];
    circle.style.width = `${end - start}px`;
    circle.style.height = `${height}px`;
    circle.style.transform = `translate3d(${start}px, -50%, 0)`;
    circle.style.opacity = activeIndex < 0 ? "0" : "1";
  }

  function point(x: number, index: number) {
    near.forEach((spring, i) => {
      const distance = Math.abs(x - (i + 0.5 - count / 2) * slot) / (slot * 2.6);
      spring.to(distance < 1 ? 0.5 + 0.5 * Math.cos(Math.PI * distance) : 0);
    });
    hover.forEach((spring, i) => {
      spring.stiffness = i === index ? 17 : 46; // старая подпись гаснет раньше, чем проступит новая
      spring.to(i === index ? 1 : 0);
    });
  }
  const pointAt = (index: number) => point((index + 0.5 - count / 2) * slot, index);

  function rest() {
    near.forEach((spring) => spring.to(0));
    hover.forEach((spring) => spring.to(0));
  }

  function resize() {
    const { clientWidth } = document.documentElement;
    slot = narrow.matches ? Math.min(84, (clientWidth - 40) / count) : DISC + GAP;
    pad = narrow.matches ? 8 : 5;
    menu.classList.toggle("named", narrow.matches);
    rest();
    if (isBusy) measureDeck();
    draw();
  }
  function measureDeck() {
    const content = deck.firstElementChild as HTMLElement;
    deckWidth.to(Math.min(content.scrollWidth, document.documentElement.clientWidth - 24));
  }

  const canHover = () => !narrow.matches && !isBusy;
  const onMove = (event: PointerEvent) => {
    if (event.pointerType !== "mouse" || !canHover()) return;
    const x = event.clientX - menu.getBoundingClientRect().left;
    const under = items.findIndex((item) => event.clientX < item.getBoundingClientRect().right);
    point(x, under < 0 ? count - 1 : under);
  };
  const onFocus = (event: FocusEvent) => {
    const index = items.indexOf(event.target as HTMLElement);
    if (index >= 0 && canHover() && items[index].matches(":focus-visible")) pointAt(index);
  };

  menu.addEventListener("pointermove", onMove);
  menu.addEventListener("pointerleave", rest);
  menu.addEventListener("focusin", onFocus);
  menu.addEventListener("focusout", rest);
  addEventListener("resize", resize);
  // Ширина панели меняется вместе с ее кнопками
  const watch = new ResizeObserver(() => isBusy && measureDeck());
  watch.observe(deck.firstElementChild!);
  resize();

  return {
    activate(index: number) {
      if (index === activeIndex) return;
      if (activeIndex < 0 || index < 0) {
        head.jump(Math.max(0, index));
        tail.jump(Math.max(0, index));
      } else {
        head.stiffness = 24;
        tail.stiffness = 11;
        head.to(index);
        tail.to(index);
      }
      activeIndex = index;
      draw();
    },
    openDeck() {
      isBusy = true;
      leftover?.remove();
      leftover = null;
      rest();
      measureDeck();
      turn.to(1);
    },
    /** Вызывать, пока кнопки панели еще на странице: гаснуть будет их копия. */
    closeDeck() {
      isBusy = false;
      leftover = deck.cloneNode(true) as HTMLElement;
      leftover.inert = true;
      leftover.setAttribute("aria-hidden", "true");
      deck.after(leftover);
      turn.to(0);
    },
    destroy() {
      menu.removeEventListener("pointermove", onMove);
      menu.removeEventListener("pointerleave", rest);
      menu.removeEventListener("focusin", onFocus);
      menu.removeEventListener("focusout", rest);
      removeEventListener("resize", resize);
      watch.disconnect();
    },
  };
}
