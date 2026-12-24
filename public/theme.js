// Выполняется до первой отрисовки.
var root = document.documentElement;

// Сохраненная тема: страница не мигает другим цветом.
try {
  var theme = localStorage.getItem("theme");
  if (theme === "b" || theme === "c") root.dataset.theme = theme;
} catch {
  // хранилище закрыто: остается тема по умолчанию
}

// Анимации появления стоят на паузе, пока страница грузится: иначе на медленном телефоне они
// проиграются раньше, чем он покажет первый кадр. Без скриптов паузы нет, и все видно сразу.
root.dataset.wait = "";
function start() {
  requestAnimationFrame(function () {
    requestAnimationFrame(function () {
      delete root.dataset.wait;
    });
  });
}
addEventListener("load", start);
setTimeout(start, 1200); // сеть медленная: дальше не ждем
