import React, { useEffect, useRef, useState } from "react";
import { api, clearAuth, saveAuth } from "./src/api.js";

const formats = ["MP3", "WAV", "FLAC", "AAC", "OGG", "M4A"];
const navigation = [
  { label: "Конвертер", href: "#converter" },
  { label: "Возможности", href: "#features" },
  { label: "Сценарии", href: "#scenarios" },
  { label: "Инструкция", href: "#instructions" },
];
const acceptedExtensions = new Set([
  "aac", "aiff", "aif", "alac", "flac", "m4a", "m4b", "mp3", "oga", "ogg", "opus", "wav", "weba", "wma",
]);
const waveformBars = 120;

function Icon({ name, size = 18 }) {
  const paths = {
    audio: <><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></>,
    upload: <><path d="M12 16V4m-5 5 5-5 5 5" /><path d="M20 16.5v2A2.5 2.5 0 0 1 17.5 21h-11A2.5 2.5 0 0 1 4 18.5v-2" /></>,
    play: <path d="m8 5 12 7-12 7V5Z" />,
    pause: <><path d="M8 5h3v14H8z" /><path d="M15 5h3v14h-3z" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    arrow: <><path d="M7 17 17 7M7 7h10v10" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    lock: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 1 1 8 0v3" /></>,
    sparkles: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 14 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14Z" /></>,
    arrowDown: <><path d="M12 4v15m-6-6 6 6 6-6" /></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
    menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
    user: <><path d="M20 21a8 8 0 0 0-16 0" /><circle cx="12" cy="8" r="4" /></>,
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></>,
    moon: <path d="M20.5 15.5A8.5 8.5 0 0 1 8.5 3.5 8.5 8.5 0 1 0 20.5 15.5Z" />,
    eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></>,
    eyeOff: <><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" /><path d="M6.61 6.61A13.5 13.5 0 0 0 2 12s3.5 7 10 7a9.12 9.12 0 0 0 5.39-1.61" /><path d="M2 2l20 20" /><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" /></>,
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

function Reveal({ as: Element = "div", className = "", delay = 0, direction = "up", children, style = {}, ...props }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    if (!("IntersectionObserver" in window)) {
      setVisible(true);
      return undefined;
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "0px 0px -60px 0px" });

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <Element
      ref={ref}
      className={`reveal reveal-${direction} ${visible ? "is-visible" : ""} ${className}`}
      style={{ "--reveal-delay": `${delay}s`, ...style }}
      {...props}
    >
      {children}
    </Element>
  );
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} КБ`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} ГБ`;
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return "0:00";
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

function RollingDigit({ digit }) {
  return (
    <span className="rolling-digit">
      <span className="rolling-strip" style={{ transform: `translateY(-${digit * 10}%)` }}>
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <span key={n}>{n}</span>)}
      </span>
    </span>
  );
}

function RollingNumber({ value }) {
  const digits = String(value).split("");
  return (
    <span className="rolling-number">
      {digits.map((d, i) => <RollingDigit key={i} digit={Number(d)} />)}
    </span>
  );
}

function formatTrimTime(seconds) {
  if (!Number.isFinite(seconds)) return "0:00.0";
  const minutes = Math.floor(seconds / 60);
  const wholeSeconds = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${minutes}:${String(wholeSeconds).padStart(2, "0")}.${tenths}`;
}

function formatPhone(value) {
  let digits = value.replace(/\D/g, "");
  if (digits[0] === "7" || digits[0] === "8") {
    digits = digits.slice(1);
  }
  digits = digits.slice(0, 10);
  if (!digits) return "";
  let result = "+7 (";
  if (digits.length > 0) result += digits.slice(0, 3);
  if (digits.length > 3) result += ") " + digits.slice(3, 6);
  if (digits.length > 6) result += "-" + digits.slice(6, 8);
  if (digits.length > 8) result += "-" + digits.slice(8, 10);
  return result;
}

function getPasswordStrength(password) {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password)) score += 1;
  if (/[a-z]/.test(password) && /[0-9]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return Math.min(score, 3);
}

function getExtension(filename) {
  return filename.split(".").pop()?.toLowerCase() || "";
}

function makeWaveform(audioBuffer) {
  const samplesPerBar = Math.max(1, Math.floor(audioBuffer.length / waveformBars));
  const channelData = Array.from({ length: audioBuffer.numberOfChannels }, (_, index) =>
    audioBuffer.getChannelData(index));

  return Array.from({ length: waveformBars }, (_, barIndex) => {
    const start = barIndex * samplesPerBar;
    const end = Math.min(start + samplesPerBar, audioBuffer.length);
    let energy = 0;
    let count = 0;

    for (let channel = 0; channel < channelData.length; channel += 1) {
      for (let sampleIndex = start; sampleIndex < end; sampleIndex += 1) {
        const sample = channelData[channel][sampleIndex];
        energy += sample * sample;
        count += 1;
      }
    }

    const rms = count ? Math.sqrt(energy / count) : 0;
    return Math.max(0.08, Math.min(1, rms * 4.5));
  });
}

async function downloadConversion(result, sourceName, format) {
  let blob = result;
  if (!(result instanceof Blob)) {
    if (!result?.downloadUrl) throw new Error("Сервер не вернул ссылку на готовый файл");
    blob = await api(result.downloadUrl);
  }
  const filename = `${sourceName.replace(/\.[^.]+$/, "")}.${format.toLowerCase()}`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const [audio, setAudio] = useState(null);
  const [urlPaste, setUrlPaste] = useState("");
  const [waveform, setWaveform] = useState([]);
  const [waveformError, setWaveformError] = useState("");
  const [format, setFormat] = useState("MP3");
  const [theme, setTheme] = useState("dark");
  const [quality, setQuality] = useState(192);
  const [sliderSmooth, setSliderSmooth] = useState(192);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [isConverting, setIsConverting] = useState(false);
  const [error, setError] = useState("");
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [authMode, setAuthMode] = useState("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authLogin, setAuthLogin] = useState("");
  const [authConfirmPassword, setAuthConfirmPassword] = useState("");
  const [authPhone, setAuthPhone] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authPending, setAuthPending] = useState(false);
  const [accountEmail, setAccountEmail] = useState(localStorage.getItem("converter_email") || "");
  const [role, setRole] = useState(localStorage.getItem("converter_role") || "");
  const passwordStrength = getPasswordStrength(authPassword);
  const inputRef = useRef(null);
  const audioRef = useRef(null);
  const waveformRef = useRef(null);
  const timeLabelRef = useRef(null);

  useEffect(() => {
    const updateScrollState = () => setScrolled(window.scrollY > 12);
    updateScrollState();
    window.addEventListener("scroll", updateScrollState, { passive: true });
    return () => window.removeEventListener("scroll", updateScrollState);
  }, []);

  useEffect(() => {
    let frameId;
    const updatePlayhead = () => {
      const player = audioRef.current;
      if (player && Number.isFinite(player.duration) && player.duration > 0) {
        const endTime = trimEnd || player.duration;
        const currentTime = Math.min(player.currentTime, endTime);
        const progress = currentTime / player.duration;
        waveformRef.current?.style.setProperty("--playback-progress", `${progress * 100}%`);

        if (isPlaying && trimEnd > trimStart && player.currentTime >= trimEnd) {
          player.pause();
          player.currentTime = trimStart;
          if (timeLabelRef.current) timeLabelRef.current.textContent = formatTime(trimStart);
          waveformRef.current?.style.setProperty("--playback-progress", `${(trimStart / player.duration) * 100}%`);
          return;
        }
      }
      if (isPlaying) frameId = window.requestAnimationFrame(updatePlayhead);
    };

    updatePlayhead();
    return () => window.cancelAnimationFrame(frameId);
  }, [audio, duration, isPlaying, trimEnd, trimStart, waveform]);

  useEffect(() => {
    document.body.style.overflow = authOpen || profileOpen ? "hidden" : menuOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [authOpen, profileOpen, menuOpen]);

  useEffect(() => {
    if (!audio) return undefined;
    let active = true;
    setWaveform([]);
    setWaveformError("");
    setTrimStart(0);
    setTrimEnd(0);
    if (timeLabelRef.current) timeLabelRef.current.textContent = "0:00";
    setDuration(0);

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      setWaveformError("В этом браузере недоступен анализ аудио.");
      return undefined;
    }

    const context = new AudioContextClass();
    audio.file.arrayBuffer()
      .then((buffer) => context.decodeAudioData(buffer))
      .then((decoded) => {
        if (active) setWaveform(makeWaveform(decoded));
      })
      .catch(() => {
        if (active) setWaveformError("Не удалось построить waveform для этого аудиофайла.");
      })
      .finally(() => context.close());

    return () => {
      active = false;
      context.close();
    };
  }, [audio]);

  useEffect(() => {
    if (!audio) return undefined;
    return () => URL.revokeObjectURL(audio.url);
  }, [audio]);

  function addAudio(file) {
    if (!file) return;
    const extension = getExtension(file.name);
    if (!file.type.startsWith("audio/") && !acceptedExtensions.has(extension)) {
      setError("Выберите аудиофайл в поддерживаемом формате.");
      return;
    }
    setError("");
    setIsPlaying(false);
    setAudio({ file, url: URL.createObjectURL(file) });
  }

  async function fetchUrlAudio(url) {
    if (!url) return;
    setError("");
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error("Не удалось загрузить аудио по ссылке.");
      const blob = await response.blob();
      if (!blob.type.startsWith("audio/")) throw new Error("Ссылка не ведёт на аудиофайл.");
      const file = new File([blob], getExtension(url) ? `audio.${getExtension(url)}` : "audio", { type: blob.type });
      setError("");
      setAudio({ file, url: URL.createObjectURL(file) });
      setUrlPaste("");
    } catch (urlError) {
      setError(urlError.message || "Не удалось загрузить аудио по ссылке.");
    }
  }

  function seekTo(event) {
    if (!audioRef.current || !duration) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const position = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
    const time = Math.max(trimStart, Math.min(trimEnd, position * duration));
    audioRef.current.currentTime = time;
    waveformRef.current?.style.setProperty("--playback-progress", `${(time / duration) * 100}%`);
    if (timeLabelRef.current) timeLabelRef.current.textContent = formatTime(time);
  }

  function clearPlaybackHighlight() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    waveformRef.current?.style.setProperty("--playback-progress", "0%");
    if (timeLabelRef.current) timeLabelRef.current.textContent = "0:00";
  }

  function updateTrimStart(value) {
    const minimumRange = Math.min(0.1, duration);
    const nextStart = Math.max(0, Math.min(Number(value), trimEnd - minimumRange));
    setTrimStart(nextStart);
    clearPlaybackHighlight();
  }

  function updateTrimEnd(value) {
    const minimumRange = Math.min(0.1, duration);
    const nextEnd = Math.min(duration, Math.max(Number(value), trimStart + minimumRange));
    setTrimEnd(nextEnd);
    clearPlaybackHighlight();
  }

  async function submitAuth(event) {
    event.preventDefault();
    setAuthError("");
    setAuthPending(true);
    try {
      if (authMode === "register") {
        if (!authLogin.trim()) throw new Error("Введите логин.");
        if (authPassword.length < 8) throw new Error("Пароль должен быть не короче 8 символов.");
        if (authPassword !== authConfirmPassword) throw new Error("Пароли не совпадают.");
        const phoneDigits = authPhone.replace(/\D/g, "");
        if (phoneDigits.length < 10) throw new Error("Введите корректный номер телефона.");
      }
      const body = authMode === "register"
        ? { login: authLogin, email: authEmail, phone: authPhone, password: authPassword }
        : { email: authEmail, password: authPassword };
      const data = await api(`/api/auth/${authMode}`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      saveAuth(data);
      setAccountEmail(data.email);
      setRole(data.role);
      setAuthOpen(false);
      setAuthPassword("");
      setAuthConfirmPassword("");
      setAuthPhone("");
      setAuthLogin("");
      setAuthEmail("");
    } catch (authRequestError) {
      setAuthError(authRequestError.message);
    } finally {
      setAuthPending(false);
    }
  }

  function logout() {
    clearAuth();
    setAccountEmail("");
    setRole("");
    setProfileOpen(false);
  }

  async function convertAudio() {
    if (!audio || isConverting) return;
    setIsConverting(true);
    setError("");
    const body = new FormData();
    body.append("file", audio.file);
    body.append("format", format);
    body.append("quality", String(quality));
    if (duration > 0) {
      body.append("trimStart", String(trimStart));
      body.append("trimEnd", String(trimEnd || duration));
    }

    try {
      const result = await api("/api/convert", { method: "POST", body });
      await downloadConversion(result, audio.file.name, format);
    } catch (conversionError) {
      setError(conversionError.message || "Не удалось конвертировать файл.");
    } finally {
      setIsConverting(false);
    }
  }

  function clearAudio() {
    if (audioRef.current) audioRef.current.pause();
    setIsPlaying(false);
    setAudio(null);
    setWaveform([]);
    setTrimStart(0);
    setTrimEnd(0);
    setError("");
  }

  return (
    <main className="app-shell" id="top" data-theme={theme}>
      <header className={`topbar ${scrolled ? "scrolled" : ""}`}>
        <div className="nav-container">
          <nav className={`topbar-inner ${scrolled ? "glass" : ""}`} aria-label="Основная навигация">
            <a className="brand" href="#top" aria-label="Аудио конвертер — на главную">
              <span className="brand-mark">
                <Icon name="audio" size={19} />
                <span className="brand-shimmer" />
              </span>
              <span className="brand-copy"><strong>Converter</strong><small>Аудио конвертер</small></span>
            </a>
            <div className="top-nav">
              {navigation.map((item) => <a key={item.href} href={item.href}>{item.label}</a>)}
            </div>
            <div className="top-actions">
              <button
                className={`nav-icon-button ${accountEmail ? "nav-profile-button" : ""}`}
                type="button"
                onClick={() => accountEmail ? setProfileOpen(true) : setAuthOpen(true)}
                aria-label={accountEmail ? "Открыть профиль" : "Войти"}
                title={accountEmail || "Войти"}
              >
                <Icon name="user" size={17} />
                {accountEmail && <span>Профиль</span>}
              </button>
              <button
                className="theme-toggle"
                type="button"
                onClick={() => {
                  const shell = document.querySelector(".app-shell");
                  shell?.classList.add("theme-switching");
                  setTheme((current) => current === "dark" ? "light" : "dark");
                  window.setTimeout(() => shell?.classList.remove("theme-switching"), 460);
                }}
                aria-label={theme === "dark" ? "Включить светлую тему" : "Включить тёмную тему"}
                title={theme === "dark" ? "Светлая тема" : "Тёмная тема"}
              >
                <span key={theme} className="theme-icon"><Icon name={theme === "dark" ? "sun" : "moon"} size={17} /></span>
              </button>
              <a className="button button-primary header-cta" href="#converter">
                <Icon name="sparkles" size={14} /> Конвертировать
              </a>
              <button
                className="mobile-menu-toggle"
                type="button"
                onClick={() => setMenuOpen((current) => !current)}
                aria-label={menuOpen ? "Закрыть меню" : "Открыть меню"}
                aria-expanded={menuOpen}
              >
                <Icon name={menuOpen ? "close" : "menu"} size={18} />
              </button>
            </div>
          </nav>
          {menuOpen && (
            <div className="mobile-menu">
              {navigation.map((item, index) => (
                <a
                  key={item.href}
                  href={item.href}
                  style={{ animationDelay: `${50 + index * 50}ms` }}
                  onClick={() => setMenuOpen(false)}
                >
                  {item.label}
                </a>
              ))}
            </div>
          )}
        </div>
      </header>

      <section className="hero" id="top">
        <div className="hero-grid" />
        <div className="hero-glow" />
        <a className="hero-badge" href="#features">
          <span className="hero-version">v1.0</span>
          <span>Конвертация в пару кликов</span>
          <Icon name="arrow" size={13} />
        </a>
        <h1 className="hero-title">Звук в новом формате<br /><span>за пару секунд</span></h1>
        <p className="hero-copy">Загрузите аудиофайл, выберите формат и настройте качество.<br />Всё необходимое — в одном простом окне.</p>
        <div className="hero-actions">
          <a className="button button-primary hero-button" href="#converter">
            <Icon name="upload" size={16} /> Загрузить аудио
          </a>
          <a className="button button-secondary hero-button" href="#instructions">Как это работает</a>
        </div>
        <ul className="hero-highlights">
          <li><Icon name="shield" size={15} /> Быстрая обработка</li>
          <li><Icon name="audio" size={15} /> 6 популярных форматов</li>
          <li><Icon name="sparkles" size={15} /> Настройка качества</li>
        </ul>
        <a className="scroll-cue" href="#converter"><span>ЛИСТАЙТЕ ВНИЗ</span><Icon name="arrowDown" size={15} /></a>
      </section>

      <section className="format-marquee" aria-label="Поддерживаемые форматы">
        <div className="marquee-layout">
          <span className="marquee-center">6 ФОРМАТОВ</span>
          <div className="marquee-track">
            <div className="marquee-flow">
              {[0, 1, 2, 3].map((group) => (
                <div className="marquee-group" key={group} aria-hidden={group > 0 || undefined}>
                  {formats.map((item, index) => (
                    <span className="marquee-item" key={`${group}-${item}-${index}`}>{item}<i /></span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="workspace" id="converter" aria-label="Конвертация аудио">
        <div className="workspace-heading">
          <div><span className="section-kicker">РАБОЧЕЕ ПРОСТРАНСТВО</span><h2>Подготовьте аудио</h2></div>
          {audio && <button className="text-button" type="button" onClick={clearAudio}><Icon name="close" size={15} /> Удалить файл</button>}
        </div>

        <div className="workspace-grid">
          <section
            className={`file-panel panel ${audio ? "has-audio" : "is-empty"} ${isDragging ? "is-dragging" : ""}`}
            onDragEnter={(event) => { event.preventDefault(); setIsDragging(true); }}
            onDragOver={(event) => event.preventDefault()}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setIsDragging(false);
            }}
            onDrop={(event) => {
              event.preventDefault();
              setIsDragging(false);
              addAudio(event.dataTransfer.files[0]);
            }}
          >
            {!audio ? (
              <div className="dropzone-wrapper">
                <button className="dropzone" type="button" onClick={() => inputRef.current?.click()}>
                  <span className="upload-illustration"><Icon name="audio" size={27} /><i>+</i></span>
                  <strong>Перетащите аудиофайл сюда</strong>
                  <span>или выберите его на устройстве</span>
                  <span className="button button-secondary browse-button"><Icon name="upload" size={15} /> Выбрать файл</span>
                  <small>MP3, WAV, FLAC, AAC, OGG и другие аудиоформаты</small>
                </button>
                <div className="url-paste">
                  <input
                    type="url"
                    placeholder="Вставьте ссылку на аудио…"
                    className="url-input"
                    onChange={(event) => setUrlPaste(event.target.value)}
                    onKeyDown={(event) => { if (event.key === "Enter" && urlPaste) { event.preventDefault(); fetchUrlAudio(urlPaste); } }}
                  />
                  <button className="button button-secondary url-button" type="button" disabled={!urlPaste} onClick={() => fetchUrlAudio(urlPaste)}>
                    <Icon name="arrow" size={14} />
                  </button>
                </div>
              </div>
            ) : (
              <div className="audio-preview">
                <div className="preview-toolbar">
                  <span className="preview-label"><span className="live-dot" /> ПРЕДПРОСМОТР</span>
                  <button className="icon-button" type="button" onClick={clearAudio} aria-label="Удалить файл"><Icon name="close" size={16} /></button>
                </div>
                <div className="waveform-card">
                  {waveform.length ? (
                    <button
                      className="waveform"
                      type="button"
                      onClick={seekTo}
                      ref={waveformRef}
                      style={{
                        "--trim-start": `${duration ? (trimStart / duration) * 100 : 0}%`,
                        "--trim-end": `${duration ? ((trimEnd || duration) / duration) * 100 : 100}%`,
                      }}
                      aria-label="Перейти к выбранному месту аудио"
                    >
                      <span className="waveform-bars">
                        {waveform.map((height, index) => (
                          <span key={index} style={{ height: `${Math.round(height * 100)}%` }} />
                        ))}
                      </span>
                      <span className="waveform-bars waveform-progress" aria-hidden="true">
                        {waveform.map((height, index) => (
                          <span key={index} style={{ height: `${Math.round(height * 100)}%` }} />
                        ))}
                      </span>
                    </button>
                  ) : (
                    <div className="waveform-loading">
                      {waveformError || "Строим waveform…"}
                    </div>
                  )}
                  <div className="waveform-times"><span ref={timeLabelRef}>0:00</span><span>{formatTime(duration)}</span></div>
                </div>
                <div className="player-controls">
                  <button
                    className="play-button"
                    type="button"
                    onClick={() => {
                      if (!audioRef.current) return;
                      if (audioRef.current.paused) {
                        if (audioRef.current.currentTime < trimStart || audioRef.current.currentTime >= trimEnd) {
                          audioRef.current.currentTime = trimStart;
                        }
                        audioRef.current.play().catch(() => setError("Не удалось воспроизвести аудио."));
                      } else {
                        audioRef.current.pause();
                      }
                    }}
                    aria-label={isPlaying ? "Приостановить" : "Воспроизвести"}
                  >
                    <Icon name={isPlaying ? "pause" : "play"} size={18} />
                  </button>
                  <div className="track-info">
                    <strong title={audio.file.name}>{audio.file.name}</strong>
                    <span>{formatBytes(audio.file.size)}{duration ? ` · ${formatTime(duration)}` : ""}</span>
                  </div>
                  <span className="format-badge">{getExtension(audio.file.name).toUpperCase() || "AUDIO"}</span>
                  <button className="replace-button" type="button" onClick={() => inputRef.current?.click()}>Заменить</button>
                </div>
                {duration > 0 && (
                  <div className="trim-controls">
                    <div className="trim-heading">
                      <span>Фрагмент для обработки</span>
                      <strong>{formatTrimTime(trimStart)} – {formatTrimTime(trimEnd || duration)}</strong>
                    </div>
                    <label className="trim-range">
                      <span>Начало</span>
                      <input
                        className="quality-slider trim-slider"
                        type="range"
                        min="0"
                        max={duration}
                        step="any"
                        value={trimStart}
                        onChange={(event) => updateTrimStart(event.target.value)}
                        style={{ "--range-progress": `${(trimStart / duration) * 100}%` }}
                        aria-label="Начало фрагмента"
                      />
                      <span>{formatTrimTime(trimStart)}</span>
                    </label>
                    <label className="trim-range">
                      <span>Конец</span>
                      <input
                        className="quality-slider trim-slider"
                        type="range"
                        min="0"
                        max={duration}
                        step="any"
                        value={trimEnd || duration}
                        onChange={(event) => updateTrimEnd(event.target.value)}
                        style={{ "--range-progress": `${((trimEnd || duration) / duration) * 100}%` }}
                        aria-label="Конец фрагмента"
                      />
                      <span>{formatTrimTime(trimEnd || duration)}</span>
                    </label>
                    <p>Оставьте выделенный фрагмент или сдвиньте ползунки, чтобы обрезать края.</p>
                  </div>
                )}
                <audio
                  ref={audioRef}
                  src={audio.url}
                  onLoadedMetadata={(event) => {
                    setDuration(event.currentTarget.duration);
                    setTrimStart(0);
                    setTrimEnd(event.currentTarget.duration);
                  }}
                  onTimeUpdate={(event) => {
                    const player = event.currentTarget;
                    const endTime = trimEnd || duration;
                    const currentTime = Math.min(player.currentTime, endTime);
                    if (timeLabelRef.current) timeLabelRef.current.textContent = formatTime(currentTime);
                    if (duration > 0) {
                      waveformRef.current?.style.setProperty("--playback-progress", `${(currentTime / duration) * 100}%`);
                    }
                    if (trimEnd > trimStart && player.currentTime >= trimEnd) {
                      player.pause();
                      player.currentTime = trimStart;
                      if (timeLabelRef.current) timeLabelRef.current.textContent = formatTime(trimStart);
                      waveformRef.current?.style.setProperty("--playback-progress", `${(trimStart / duration) * 100}%`);
                    }
                  }}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onEnded={() => setIsPlaying(false)}
                />
              </div>
            )}
          </section>

          <section className="settings-panel panel">
            <div className="settings-heading">
              <span className="settings-icon"><Icon name="sparkles" size={17} /></span>
              <div><h2>Настройки конвертации</h2><p>Выберите параметры результата</p></div>
            </div>
            <div className="setting-block">
              <div className="setting-label-row"><span className="setting-label">Формат файла</span><span className="setting-index">01 / ФОРМАТ</span></div>
              <div className="format-options">
                {formats.map((item) => (
                  <button
                    className={`format-option ${format === item ? "is-active" : ""}`}
                    type="button"
                    key={item}
                    onClick={() => setFormat(item)}
                    aria-pressed={format === item}
                  >
                    {item}
                  </button>
                ))}
              </div>
              <div className="format-hint"><span className="format-hint-dot" /> На выходе: <strong>.{format.toLowerCase()}</strong></div>
            </div>
            <div className="settings-divider" />
            <div className="setting-block quality-block">
              <div className="setting-label-row"><span className="setting-label">Битрейт</span><span className="setting-index">02 / КАЧЕСТВО</span></div>
              <div className="quality-heading"><span>Качество звучания</span><strong><RollingNumber value={quality} /> <small>кбит/с</small></strong></div>
              <input
                className="quality-slider"
                type="range"
                min="96"
                max="320"
                step="1"
                value={sliderSmooth}
                onChange={(event) => {
                  const v = Number(event.target.value);
                  setSliderSmooth(v);
                  setQuality(Math.round(v / 32) * 32);
                }}
                style={{ "--range-progress": `${((sliderSmooth - 96) / (320 - 96)) * 100}%` }}
                aria-label="Битрейт аудио"
              />
              <div className="range-labels"><span>Компактный</span><span>Высокое качество</span></div>
            </div>
            <div className="settings-divider" />
            <div className="quota-card" aria-label="Лимиты конвертации">
              <div className="quota-topline">
                <span className="quota-label">ЛИМИТЫ КОНВЕРТАЦИИ</span>
                <span className="guest-pill"><span /> {accountEmail ? "Аккаунт" : "Бесплатно"}</span>
              </div>
              <div className="quota-plan-grid">
                <div className={`quota-plan ${accountEmail ? "" : "is-current"}`}>
                  <span>Гость</span>
                  <strong>10 <small>обработок / день</small></strong>
                  <span>до 50 МБ на файл</span>
                </div>
                <div className={`quota-plan ${accountEmail ? "is-current" : ""}`}>
                  <span>После входа</span>
                  <strong>150 <small>обработок / день</small></strong>
                  <span>до 500 МБ в день</span>
                </div>
              </div>
            </div>
            <div className="settings-divider" />
            <div className="settings-note"><Icon name="lock" size={15} /><span>Файл будет обработан и подготовлен к скачиванию.</span></div>
            {error && <p className="error-message" role="alert">{error}</p>}
            <div className="action-footer">
              <div className="selection-summary"><span>Формат результата</span><strong>{format}</strong></div>
              <button className="button button-primary convert-button" type="button" disabled={!audio || isConverting} onClick={convertAudio}>
                <Icon name="sparkles" size={15} /> {isConverting ? "Конвертируем…" : "Конвертировать"}
                <Icon name="arrow" size={15} />
              </button>
              <p className="privacy-note"><Icon name="shield" size={12} /> Без регистрации и лишних настроек</p>
            </div>
          </section>
        </div>
        <input
          className="visually-hidden"
          ref={inputRef}
          type="file"
          accept="audio/*,.aac,.aiff,.aif,.alac,.flac,.m4a,.mp3,.oga,.ogg,.opus,.wav,.weba,.wma"
          onChange={(event) => {
            addAudio(event.target.files[0]);
            event.target.value = "";
          }}
        />
      </section>

      <section className="info-section" id="features">
        <div className="info-container">
          <SectionHeading
            eyebrow="Возможности"
            title="Всё для работы со звуком"
            description="Конвертер собран так, чтобы подготовка аудио занимала минимум времени."
          />
          <div className="feature-grid">
            {[
              { icon: "audio", title: "6 аудиоформатов", text: "Выбирайте MP3, WAV, FLAC, AAC, OGG или M4A для подходящей задачи." },
              { icon: "sparkles", title: "Настройка битрейта", text: "Настраивайте качество звучания и размер файла под свой сценарий." },
              { icon: "audio", title: "Waveform и предпросмотр", text: "Проверьте звуковую волну и прослушайте исходный файл перед конвертацией." },
              { icon: "shield", title: "Один файл за раз", text: "Понятный процесс без лишних параметров и сложных экранов." },
              { icon: "check", title: "Скачивание результата", text: "Сохраните готовый файл сразу после обработки." },
              { icon: "lock", title: "Приватная обработка", text: "Загруженные аудиофайлы используются только для конвертации." },
            ].map((feature, index) => (
              <Reveal
                as="article"
                className="info-card feature-card"
                key={feature.title}
                delay={index * 0.06}
              >
                <span className="info-card-icon"><Icon name={feature.icon} size={21} /></span>
                <h3>{feature.title}</h3>
                <p>{feature.text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="info-section info-secondary" id="scenarios">
        <div className="info-container">
          <SectionHeading
            eyebrow="Сценарии"
            title="Один конвертер — разные задачи"
            description="Подготовьте аудио для прослушивания, монтажа или хранения в архиве."
          />
          <div className="info-card-grid scenario-grid">
            {[
              { icon: "audio", title: "Для музыки и плееров", text: "Сохраните треки в MP3 или AAC для удобного прослушивания на любом устройстве." },
              { icon: "sparkles", title: "Для монтажа и записи", text: "Выберите WAV или FLAC, когда важны качество звука и дальнейшая обработка." },
              { icon: "shield", title: "Для отправки и хранения", text: "Подберите баланс размера и качества, чтобы делиться файлами и экономить место." },
            ].map((scenario, index) => (
              <Reveal as="article" className="info-card scenario-card" key={scenario.title} delay={index * 0.08}>
                <span className="info-card-icon"><Icon name={scenario.icon} size={21} /></span>
                <h3>{scenario.title}</h3>
                <p>{scenario.text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="info-section" id="instructions">
        <div className="info-container">
          <SectionHeading
            eyebrow="Как это работает"
            title="Три шага до готового аудио"
            description="От загрузки записи до скачивания результата — всё в одном окне."
          />
          <div className="info-card-grid steps-grid">
            {[
              { number: "01", title: "Добавьте аудио", text: "Перетащите аудиофайл в область загрузки или выберите его на устройстве." },
              { number: "02", title: "Выберите параметры", text: "Укажите формат результата и настройте битрейт под свою задачу." },
              { number: "03", title: "Скачайте файл", text: "Запустите конвертацию и сохраните готовое аудио на устройство." },
            ].map((step, index) => (
              <Reveal as="article" className="info-card step-card" key={step.number} delay={index * 0.1} direction="left">
                <span className="step-number">{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </Reveal>
            ))}
          </div>
          <Reveal className="info-cta">
            <p className="info-cta-title">Готовы подготовить аудио?</p>
            <p className="info-cta-copy">Добавьте файл и настройте конвертацию в рабочем окне.</p>
            <a className="button button-primary info-cta-button" href="#converter">
              Перейти к конвертеру <Icon name="arrowDown" size={16} />
            </a>
          </Reveal>
        </div>
      </section>

      <footer className="page-footer">
        <div className="footer-content">
          <a className="github-link" href="https://github.com/ut0ku/audio-converter" target="_blank" rel="noreferrer" aria-label="Открыть GitHub">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
            </svg>
          </a>
          <p>© {new Date().getFullYear()} Converter. Сделано с заботой о приватности.</p>
        </div>
      </footer>

      {authOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setAuthOpen(false)}>
          <section className="processing-modal auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
            <button className="modal-close icon-button" type="button" onClick={() => setAuthOpen(false)} aria-label="Закрыть"><Icon name="close" size={18} /></button>
            <span className="section-kicker">{authMode === "login" ? "ВОЙТИ" : "РЕГИСТРАЦИЯ"}</span>
            <h2 id="auth-title">{authMode === "login" ? "Аккаунт конвертера" : "Создать аккаунт"}</h2>
            <form className="auth-form" onSubmit={submitAuth}>
              {authMode === "login" ? (
                <>
                  <input type="email" autoComplete="email" required placeholder="Email" value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} />
                  <div className="password-field">
                    <input type={showPassword ? "text" : "password"} autoComplete="current-password" required minLength={8} placeholder="Пароль (минимум 8)" value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} />
                    <button className="password-toggle" type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}>
                      <Icon name={showPassword ? "eyeOff" : "eye"} size={16} />
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <input type="text" autoComplete="username" required placeholder="Логин" value={authLogin} onChange={(event) => setAuthLogin(event.target.value)} />
                  <input type="email" autoComplete="email" required placeholder="Email" value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} />
                  <input type="tel" autoComplete="tel" required placeholder="Телефон" value={authPhone} onChange={(event) => setAuthPhone(formatPhone(event.target.value))} />
                  <div className="password-field">
                    <input type={showPassword ? "text" : "password"} autoComplete="new-password" required minLength={8} placeholder="Пароль (минимум 8)" value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} />
                    <button className="password-toggle" type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}>
                      <Icon name={showPassword ? "eyeOff" : "eye"} size={16} />
                    </button>
                  </div>
                  <div className="password-strength">
                    <span className="strength-label">Надёжность пароля:</span>
                    <div className="strength-bars">
                      <div className={`strength-bar ${passwordStrength >= 1 ? "filled" : ""}`} />
                      <div className={`strength-bar ${passwordStrength >= 2 ? "filled" : ""}`} />
                      <div className={`strength-bar ${passwordStrength >= 3 ? "filled" : ""}`} />
                    </div>
                  </div>
                  <div className="password-field">
                    <input type={showConfirmPassword ? "text" : "password"} autoComplete="new-password" required placeholder="Подтвердите пароль" value={authConfirmPassword} onChange={(event) => setAuthConfirmPassword(event.target.value)} />
                    <button className="password-toggle" type="button" onClick={() => setShowConfirmPassword((v) => !v)} aria-label={showConfirmPassword ? "Скрыть пароль" : "Показать пароль"}>
                      <Icon name={showConfirmPassword ? "eyeOff" : "eye"} size={16} />
                    </button>
                  </div>
                </>
              )}
              {authError && <p className="auth-error" role="alert">{authError}</p>}
              <button className="button button-primary modal-done" type="submit" disabled={authPending}>
                {authPending ? "Подождите…" : authMode === "login" ? "Войти" : "Создать аккаунт"}
              </button>
              <button className="text-button auth-switch" type="button" onClick={() => {
                setAuthMode((mode) => mode === "login" ? "register" : "login");
                setAuthError("");
                setAuthLogin("");
                setAuthEmail("");
                setAuthPassword("");
                setAuthConfirmPassword("");
                setAuthPhone("");
                setShowPassword(false);
                setShowConfirmPassword(false);
              }}>
                {authMode === "login" ? "Нет аккаунта? Зарегистрироваться" : "Уже есть аккаунт? Войти"}
              </button>
            </form>
          </section>
        </div>
      )}

      {profileOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setProfileOpen(false)}>
          <section className="processing-modal auth-modal" role="dialog" aria-modal="true" aria-labelledby="profile-title">
            <button className="modal-close icon-button" type="button" onClick={() => setProfileOpen(false)} aria-label="Закрыть профиль"><Icon name="close" size={18} /></button>
            <span className="section-kicker">АККАУНТ</span>
            <h2 id="profile-title">Профиль</h2>
            <p className="profile-email">{accountEmail}</p>
            <p className="profile-role">{role === "ADMIN" ? "Администратор" : "Клиент"}</p>
            <button className="text-button profile-logout" type="button" onClick={logout}>Выйти из аккаунта</button>
          </section>
        </div>
      )}
    </main>
  );
}

function SectionHeading({ eyebrow, title, description }) {
  return (
    <div className="info-heading">
      <Reveal className="info-eyebrow"><Icon name="sparkles" size={14} /> {eyebrow}</Reveal>
      <Reveal as="h2" className="info-title" delay={0.05}>{title}</Reveal>
      <Reveal as="p" className="info-description" delay={0.12}>{description}</Reveal>
    </div>
  );
}
