/** Элемент гаснет, и только потом его убирают со страницы. */
export function fadeOut(node: HTMLElement): Promise<unknown> {
  node.inert = true;
  return node.animate([{}, { opacity: 0, transform: "translate3d(0, 12px, 0)" }], {
    duration: 260,
    easing: "ease-out",
    fill: "forwards",
  }).finished;
}
