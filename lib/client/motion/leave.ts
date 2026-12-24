/**
 * Плавно убирает элементы перед сменой экрана. Обещание выполняется, когда они погасли.
 * Элементы так и остаются погасшими, поэтому сразу после этого их надо убрать со страницы.
 */
export async function leave(elements: Iterable<Element>): Promise<void> {
  const visible = [...elements].filter((element) => {
    const { top, bottom } = element.getBoundingClientRect();
    return bottom > 0 && top < innerHeight;
  });
  await Promise.allSettled(
    visible.map(
      (element, index) =>
        element.animate([{ opacity: 0, transform: "translate3d(0, -14px, 0)" }], {
          duration: 190,
          delay: Math.min(index, 6) * 16,
          easing: "cubic-bezier(.4, 0, 1, 1)",
          fill: "forwards",
        }).finished,
    ),
  );
}
