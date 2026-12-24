// Ставит сохраненную тему до первой отрисовки, поэтому страница не мигает другим цветом.
try {
  var theme = localStorage.getItem("theme");
  if (theme === "b" || theme === "c") document.documentElement.dataset.theme = theme;
} catch {
  // хранилище закрыто: остается тема по умолчанию
}
