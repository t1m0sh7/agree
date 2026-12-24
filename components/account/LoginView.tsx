"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, ViewTransition, type FormEvent } from "react";
import { Fold } from "@/components/ui/Fold";
import { Icon } from "@/components/ui/Icon";
import { explainError, safeNext } from "@/lib/client/auth-messages";
import { loadSupabase, startSession, useSession } from "@/lib/client/store/session";
import { isSupabaseEnabled } from "@/lib/supabase/enabled";
import { NoAccounts } from "./NoAccounts";
import "@/components/home/home.css";
import "./account.css";

const MIN_PASSWORD = 8;

type Mode = "signin" | "signup";
type Step = "email" | "password";

export function LoginView() {
  return isSupabaseEnabled ? <Login /> : <NoAccounts />;
}

/**
 * Вход одной строкой: сначала почта, потом пароль. Это та же строка, что поле на главной,
 * и после входа она превращается в него (ViewTransition с общим именем composer).
 */
function Login() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const isSignedIn = useSession().status === "user";
  const [mode, setMode] = useState<Mode>(params.has("new") ? "signup" : "signin");
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const emailInput = useRef<HTMLInputElement>(null);
  const passwordInput = useRef<HTMLInputElement>(null);

  const isSignup = mode === "signup";
  const isEmailStep = step === "email";

  useEffect(() => {
    void startSession();
    router.prefetch(next); // следующая страница готова заранее: строка перетекает без паузы
  }, [router, next]);

  // Вошли сейчас или были внутри и раньше: здесь больше делать нечего.
  useEffect(() => {
    if (isSignedIn) router.replace(next);
  }, [isSignedIn, router, next]);

  function goTo(target: Step, text: string | null = null) {
    setStep(target);
    setMessage(text);
    requestAnimationFrame(() => (target === "email" ? emailInput : passwordInput).current?.focus());
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (isBusy) return;

    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return goTo("email", "Введите почту, например anna@mail.ru");
    // Менеджер паролей заполняет оба поля сразу: тогда второй шаг не нужен.
    if (isEmailStep && !password) return goTo("password");
    if (!password) return goTo("password", "Введите пароль");
    if (isSignup && password.length < MIN_PASSWORD) {
      return goTo("password", `Пароль слишком короткий, нужно от ${MIN_PASSWORD} символов`);
    }

    setMessage(null);
    setIsBusy(true);
    const problem = await authorize(mode, email.trim(), password, next);
    if (!problem) return; // дальше переход на главную, кнопка до него остается занятой
    setIsBusy(false);
    setMessage(problem);
  }

  function switchMode() {
    setMessage(null);
    setMode(isSignup ? "signin" : "signup");
  }

  return (
    <div className="home" data-status="idle">
      <h1 className="ask" key={mode}>
        <span className="login-title arrive">{isSignup ? "Создайте аккаунт" : "С возвращением"}</span>
      </h1>
      <div className="entry">
        <ViewTransition name="composer" share="composer-morph" default="none">
          <form className="login-line glass arrive" onSubmit={submit} noValidate aria-busy={isBusy}>
            {isEmailStep ? null : (
              <button
                type="button"
                className="btn quiet round"
                aria-label="Изменить почту"
                onClick={() => goTo("email")}
              >
                <Icon name="back" />
              </button>
            )}
            {/* Оба поля всегда на странице: так менеджер паролей узнает форму и запоминает пару. */}
            <input
              ref={emailInput}
              type="email"
              name="email"
              autoComplete="username"
              placeholder="Почта"
              aria-label="Почта"
              autoFocus
              className={isEmailStep ? undefined : "away"}
              tabIndex={isEmailStep ? undefined : -1}
              aria-hidden={!isEmailStep}
              aria-describedby="login-message"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <input
              ref={passwordInput}
              type="password"
              name="password"
              autoComplete={isSignup ? "new-password" : "current-password"}
              placeholder={isSignup ? `Пароль, от ${MIN_PASSWORD} символов` : "Пароль"}
              aria-label="Пароль"
              className={isEmailStep ? "away" : undefined}
              tabIndex={isEmailStep ? -1 : undefined}
              aria-hidden={isEmailStep}
              aria-describedby="login-message"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <button type="submit" className={isBusy ? "btn main on" : "btn main"} disabled={isBusy}>
              <span className="swap">
                <span aria-hidden={isBusy}>{isEmailStep ? "Дальше" : isSignup ? "Создать" : "Войти"}</span>
                <span aria-hidden={!isBusy}>
                  <i className="ring" />
                </span>
              </span>
            </button>
          </form>
        </ViewTransition>

        <div id="login-message" role="alert">
          <Fold open={message !== null}>
            <p className="strip glass">{message}</p>
          </Fold>
        </div>

        <p className="login-switch">
          {isSignup ? "Уже есть аккаунт?" : "Впервые здесь?"}
          <button type="button" className="btn quiet" onClick={switchMode}>
            {isSignup ? "Войти" : "Создать аккаунт"}
          </button>
        </p>
      </div>
    </div>
  );
}

/** Возвращает сообщение о проблеме или null, если все получилось. */
async function authorize(mode: Mode, email: string, password: string, next: string): Promise<string | null> {
  try {
    const { auth } = await loadSupabase();
    if (mode === "signin") {
      const { error } = await auth.signInWithPassword({ email, password });
      return error ? explainError(error) : null;
    }
    const { data, error } = await auth.signUp({
      email,
      password,
      options: { emailRedirectTo: location.origin + next }, // ссылка из письма вернет на приглашение
    });
    if (error) return explainError(error);
    if (data.session) return null;
    // Включено подтверждение почты. Занятый адрес Supabase выдает только пустым списком identities.
    return data.user?.identities?.length === 0
      ? explainError({ code: "user_already_exists" })
      : "Мы отправили письмо. Откройте ссылку в нем, и аккаунт заработает";
  } catch (error) {
    return explainError(error);
  }
}
