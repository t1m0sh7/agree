// Движение меню внизу. Иконка растет под курсором и раздвигает соседей, светлая плитка переезжает
// к открытому разделу, справа раскрываются темы, а для выбранных задач полоса становится панелью.
// Размеры и места считаются из пружин и рисуются в одном кадре.
import { clamp, createSpring, ramp } from "./spring";

const TILE = 48; // плитка раздела: полоса 64 минус отступы по 8
const INSET = 8;
const GAP = 4;
const GROW = 0.24; // насколько растет иконка
const SPREAD = 10; // насколько расступаются соседи
const SWATCH = 44;
const NARROW = "(hover: none), (max-width: 767px)";

export type Dock = ReturnType<typeof createDock>;

export function createDock(menu: HTMLElement) {
  const all = (selector: string) => [...menu.querySelectorAll<HTMLElement>(selector)];
  const one = (selector: string) => menu.querySelector<HTMLElement>(selector)!;
  const items = all("[data-item]");
  const icons = all(".ico");
  const discs = all(".disc");
  const tips = all(".menu-tip");
  const swatches = all(".menu-themes button");
  const [glass, list, tile, themes, fanBox, deck] = [
    ".menu-glass",
    ".menu-items",
    ".menu-tile",
    ".menu-themes",
    ".menu-fan",
    ".menu-deck",
  ].map(one);
  const count = items.length;

  const narrow = matchMedia(NARROW); // телефон: подписи видны всегда, увеличения нет
  let slot = TILE + GAP;
  let pad = INSET;
  let activeIndex = -1;
  let isBusy = false;
  let leftover: HTMLElement | null = null; // копия панели, которая гаснет после закрытия

  const near = items.map(() => createSpring(0, 15, draw)); // близость курсора, 0..1
  const hover = items.map(() => createSpring(0, 20, draw)); // подпись и подложка
  const head = createSpring(0, 20, draw); // края плитки едут с разной скоростью
  const tail = createSpring(0, 20, draw);
  const turn = createSpring(0, 13, draw, () => {
    if (turn.target === 0) leftover?.remove();
  }); // 0 меню, 1 панель
  const deckWidth = createSpring(300, 15, draw);
  const fan = createSpring(0, 14, draw); // темы: 0 свернуты, 1 раскрыты

  function draw() {
    const scale = near.map((spring) => 1 + spring.value * GROW);
    const width = near.map((spring) => slot + (narrow.matches ? 0 : spring.value * SPREAD));
    const total = width.reduce((sum, value) => sum + value, 0);
    const left = width.map((_, i) =>
      width.slice(0, i).reduce((sum, value) => sum + value, -total / 2),
    );
    const center = (i: number) => left[i] + width[i] / 2;

    const menuWidth = total + pad * 2;
    const full = menuWidth + (deckWidth.value - menuWidth) * turn.value;
    // Полоса растет только вправо, поэтому пункты под курсором стоят на месте
    const extra = narrow.matches ? 0 : swatches.length * SWATCH * fan.value * (1 - turn.value);
    glass.style.width = `${full + extra}px`;
    glass.style.left = `${-full / 2}px`;
    list.style.opacity = String(1 - ramp(turn.value, 0, 0.42));
    list.style.scale = String(1 - 0.1 * ramp(turn.value, 0, 0.6));
    themes.style.transform = narrow.matches
      ? `translate3d(calc(${center(count - 1)}px - 50%), ${(1 - fan.value) * 16}px, 0)`
      : `translate3d(${total / 2}px, 0, 0)`;
    themes.style.opacity = narrow.matches ? String(ramp(fan.value, 0, 0.7)) : "1";
    // Образцы открывает и закрывает сам край полосы: окно всегда той же ширины, что и ее правая часть
    fanBox.style.width = narrow.matches ? "" : `${Math.max(0, full / 2 + extra - total / 2)}px`;
    swatches.forEach((swatch, i) => {
      const step = narrow.matches ? swatches.length - 1 - i : i;
      const shown = narrow.matches
        ? ramp(fan.value, step * 0.16, 0.6)
        : ramp(extra / SWATCH, i + 0.3, 0.7) * (1 - ramp(turn.value, 0, 0.42));
      swatch.style.opacity = String(shown);
      swatch.style.scale = String(0.6 + 0.4 * shown);
    });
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
      discs[i].style.transform = `scale(${0.86 + 0.14 * shown})`;
      discs[i].style.opacity = String(shown);
      tips[i].style.opacity = String(ramp(shown, 0.12, 0.88));
      tips[i].style.transform =
        `translate3d(calc(${center(i)}px - 50%), ${(1 - shown) * 9}px, 0) scale(${0.92 + 0.08 * shown})`;
    });

    // Место плитки в долях пункта: между двумя соседями он вытягивается
    const at = (position: number, side: -1 | 1) => {
      const i = clamp(Math.floor(position), 0, count - 1);
      const next = Math.min(count - 1, i + 1);
      const edge = (k: number) => center(k) + (side * (narrow.matches ? slot : TILE)) / 2;
      return edge(i) + (position - i) * (edge(next) - edge(i));
    };
    const start = at(Math.min(head.value, tail.value), -1);
    const end = at(Math.max(head.value, tail.value), 1);
    tile.style.width = `${end - start}px`;
    tile.style.transform = `translate3d(${start}px, 0, 0)`;
    tile.style.opacity = activeIndex < 0 ? "0" : "1";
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
    slot = narrow.matches ? Math.min(84, (clientWidth - 40) / count) : TILE + GAP;
    pad = narrow.matches ? INSET : INSET - GAP / 2;
    menu.classList.toggle("named", narrow.matches);
    rest();
    if (isBusy) measureDeck();
    draw();
  }
  function measureDeck() {
    const content = deck.firstElementChild as HTMLElement;
    deckWidth.to(Math.min(content.scrollWidth, document.documentElement.clientWidth - 24));
  }

  // Смена темы присылает ложный уход курсора: тогда ждем его следующего движения
  function onLeave() {
    if (document.documentElement.classList.contains("repaint")) {
      addEventListener("pointermove", onLeave, { once: true });
    } else if (!menu.matches(":hover")) rest();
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
  menu.addEventListener("pointerleave", onLeave);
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
      fan.to(0);
      measureDeck();
      turn.to(1);
    },
    openThemes(isOpen: boolean) {
      fan.to(isOpen && !isBusy ? 1 : 0);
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
      menu.removeEventListener("pointerleave", onLeave);
      removeEventListener("pointermove", onLeave);
      menu.removeEventListener("focusin", onFocus);
      menu.removeEventListener("focusout", rest);
      removeEventListener("resize", resize);
      watch.disconnect();
    },
  };
}
